/**
 * 넓힌 일의 요청문과 받은 글 읽기(DB 없음). 표는 contract.js의 AI_TASK_KINDS.
 * - 스킬 길(응답·학습계획서·양식): 스킬이 모델에게 보내려던 말을 그대로 「작성 규칙」에 싣는다.
 * - 그림: 그릴 것만 보낸다(파일로 받는다). 웹 조사: 물을 것을 보내고, 받은 글의 주소를 출처로 센다.
 */
import { answerMark, requestMark } from "./contract.js";
import { cleanAnswer, DOC_CONTENT_MAX } from "./answer.js";

const textOf = (value) => (typeof value === "string" ? value.trim() : "");

/** 붙잡은 모델 호출의 글. 그림 자료는 실리지 않으니 몇 장인지만 센다. */
export const callText = (call = {}) => {
  const parts = [];
  let images = 0;
  for (const message of Array.isArray(call.messages) ? call.messages : []) {
    if (typeof message?.content === "string") parts.push(message.content);
    for (const part of Array.isArray(message?.content) ? message.content : []) {
      if (part?.type === "text" && part.text) parts.push(part.text);
      else if (part?.type === "image") images += 1;
    }
  }
  return { text: parts.join("\n\n").trim(), images };
};

/** 스킬 길의 작성 규칙: 역할(스킬의 시스템 지시) + 할 일과 자료(스킬이 모델에게 주려던 글) + 돌려줄 모양. */
export const skillRulesText = ({ code, call }) => {
  const { text, images } = callText(call);
  return [
    `# 작성 규칙 (${requestMark(code)})`,
    "",
    "## 역할",
    textOf(call?.systemInstruction) || "학교 업무 초안을 쓰는 도우미입니다.",
    "",
    "## 할 일과 자료",
    text,
    "",
    "## 돌려주는 모양",
    `- 답변 첫 줄에 ${answerMark(code)} 을 그대로 적고, 그 아래에는 위 「출력 형식」 그대로만 주세요.`,
    "- 「학생1」처럼 바꿔 둔 이름은 그대로 두세요. 학교에서 원래 이름으로 되돌려요.",
    ...(images ? [`- 그림 자료 ${images}장은 이 요청에 실리지 않았어요. 필요하면 선생님이 따로 붙여요.`] : []),
  ].join("\n");
};

const closing = (code) => `「작성 규칙」을 지키고, 답변 첫 줄에 ${answerMark(code)} 표시를 먼저 적어 주세요.`;

export const skillRequestText = ({ code, label, said }) =>
  [`「${label}」 작성을 부탁해요.`, "", "요청", said || "(작성 규칙의 「할 일과 자료」를 봐 주세요)", "", closing(code)].join("\n");

export const imageRequestText = ({ code, said }) =>
  [
    "그림을 그려 주세요.",
    "",
    "그릴 것",
    said,
    "",
    "- 학교 문서·게시글에 넣기 좋게 깔끔하게 그려 주세요(가로세로 1024 안팎).",
    "- 실제 학생 얼굴·이름은 넣지 마세요.",
    `- 그림 파일로 주시면 돼요. (요청 번호 ${answerMark(code)})`,
  ].join("\n");

export const researchRequestText = ({ code, said }) =>
  [
    "웹에서 조사해 주세요.",
    "",
    "물을 것",
    said,
    "",
    "- 믿을 만한 출처를 찾아 핵심을 한국어로 정리해 주세요. 날짜·금액·조건은 출처에 적힌 그대로요.",
    "- 끝에 「출처」를 두고, 읽은 페이지 주소를 줄마다 적어 주세요.",
    `- 답변 첫 줄에 ${answerMark(code)} 표시를 먼저 적어 주세요.`,
  ].join("\n");

const URL_RE = /https?:\/\/[^\s<>()\]"'」]+/g;

/** 웹 조사 답: 본문과 출처 주소(겹친 것은 하나로). 한도를 넘으면 자르지 않고 알린다. */
export const readResearchAnswer = (text) => {
  const body = cleanAnswer(text);
  if (!body) return { error: "가져올 답변이 비어 있어요. 앱의 답변을 복사한 뒤 다시 눌러 주세요." };
  if (body.length > DOC_CONTENT_MAX) return { error: `답변이 너무 길어요(${body.length.toLocaleString("ko-KR")}자, ${DOC_CONTENT_MAX.toLocaleString("ko-KR")}자까지).` };
  const sources = [...new Set((body.match(URL_RE) || []).map((url) => url.replace(/[.,;:]+$/, "")))];
  return { body, sources, read: sources.length ? `출처 ${sources.length}곳` : "출처 주소 없음" };
};

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const DATA_URL = /^data:(image\/[a-z+]+);base64,([a-z0-9+/=\s]+)$/i;

/** 그림 답: data URL을 바이트로. 종류·크기를 본다(크면 자르지 않고 알린다). */
export const readImageAnswer = (dataUrl, maxBytes) => {
  const match = String(dataUrl || "").match(DATA_URL);
  if (!match) return { error: "그림을 읽지 못했어요. 앱에서 그림을 저장한 뒤 「그림 고르기」로 골라 주세요." };
  const mimeType = match[1].toLowerCase();
  if (!IMAGE_TYPES.has(mimeType)) return { error: "PNG·JPG·WEBP 그림만 받을 수 있어요." };
  const bytes = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  if (!bytes.length) return { error: "그림이 비어 있어요." };
  if (bytes.length > maxBytes) return { error: `그림이 너무 커요(${Math.ceil(bytes.length / 1024).toLocaleString("ko-KR")}KB, ${Math.ceil(maxBytes / 1024).toLocaleString("ko-KR")}KB까지).` };
  return { bytes, mimeType };
};
