/**
 * 넓힌 일의 요청문과 받은 글 읽기(DB 없음). 표는 contract.js의 AI_TASK_KINDS.
 * 요청은 묶음 칸만 만들고 글로 짓는 것은 bundle.js다(2026-12-20 1a).
 * - 스킬 길(응답·학습계획서·양식): 스킬이 모델에게 보내려던 말을 그대로 「자료」·「학교 지침」에 싣는다.
 * - 그림·웹 조사: 선생님 말과 열린 화면 자료를 싣는다. 그림은 파일로, 조사는 출처 붙은 글로 받는다.
 */
import { cleanAnswer, DOC_CONTENT_MAX } from "./answer.js";
import { NAME_LINE } from "./request.js";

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

/** 그림 자료는 요청에 실리지 않는다는 줄(있을 때만). */
const imageNote = (images) => (images ? `그림 자료 ${images}장은 이 요청에 실리지 않았어요. 필요하면 선생님이 따로 붙여요.` : "");

/**
 * 스킬 길의 묶음 칸: 스킬의 시스템 지시(역할과 학교 지침)와 스킬이 모델에게 주려던 글(할 일과 자료, 출력 형식)을 그대로 싣는다.
 * @param {{ label: string, said: string, call: { systemInstruction?: string, messages?: any[] } }} p
 */
export const skillParts = ({ label, said, call }) => {
  const { text, images } = callText(call);
  return {
    title: `「${label}」 작성을 부탁해요.`,
    task: said ? `선생님 요청: ${said}\n아래 「자료」에 적힌 할 일을 「학교 지침」대로 해 주세요.` : "아래 「자료」에 적힌 할 일을 「학교 지침」대로 해 주세요.",
    material: [{ label: "할 일과 자료(출력 형식 포함)", text }],
    guidelines: textOf(call?.systemInstruction),
    shape: `그 아래에는 「자료」의 「출력 형식」 그대로만 주세요. 인사말이나 설명은 빼 주세요.
출력 형식의 표시(<<<FIELD …>>>·<<<SLOT …>>> 같은 줄)는 글자 하나 바꾸지 말고, 전체를 \`\`\`text 코드 블록 하나에 담아 주세요. 앱 화면에서 복사하면 표시가 바뀌어 칸을 못 찾아요.
쓸 사실(날짜·대상·금액·까닭 등)이 「할 일」과 「자료」에 없으면 지어내거나 빈칸 표시로 채우지 말고, 출력 대신 무엇이 필요한지 먼저 물어 주세요.
${NAME_LINE}
${imageNote(images)}`,
  };
};

const FIRST_FENCE = /```[\w-]*[ \t]*\n([\s\S]*?)\n?```/;
/**
 * 스킬 길의 받은 글: 표시 줄을 지우고, 코드 블록이 있으면 그 안쪽만(앞뒤 인사·설명 글을 빼고). 요청이 출력 형식을 코드 블록
 * 하나에 담아 달라고 한다(앱이 <<<SLOT>>> 표시를 바꾸지 않게, 2026-12-22 #DPNVR).
 */
export const skillAnswerBody = (text) => {
  const body = cleanAnswer(text);
  const fenced = body.match(FIRST_FENCE);
  return fenced && fenced[1].trim() ? fenced[1].trim() : body;
};

/** 그림 길의 묶음 칸. 그림은 파일로 받는다. */
export const imageParts = ({ said, screen = null }) => ({
  title: "그림을 그려 주세요.",
  task: `그릴 것: ${said}`,
  material: [{ label: "선생님 말", text: said }, ...(screen ? [screen] : [])],
  guidelines: "",
  shape: `그 아래에 그림 파일 하나를 주세요(가로세로 1024 안팎).
학교 문서·게시글에 넣기 좋게 깔끔하게 그려 주세요.
실제 학생 얼굴은 그리지 마세요.
${NAME_LINE}`,
});

/** 웹 조사 길의 묶음 칸. 받은 글의 주소를 출처로 센다. */
export const researchParts = ({ said, screen = null }) => ({
  title: "웹에서 조사해 주세요.",
  task: `물을 것: ${said}`,
  material: [{ label: "선생님 말", text: said }, ...(screen ? [screen] : [])],
  guidelines: "",
  shape: `믿을 만한 출처를 찾아 핵심을 한국어로 정리해 주세요. 날짜·금액·조건은 출처에 적힌 그대로요.
끝에 「출처」를 두고, 읽은 페이지 주소를 줄마다 적어 주세요.
${NAME_LINE}`,
});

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
