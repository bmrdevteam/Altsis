/**
 * 응답 초안(기안·신청서)에서 빠진 사실은 쓰기 전에 묻는다(2026-12-20 선생님 「앞당겨 만들기」).
 *
 * 재료 계약(alter/tools/lib/filingAsk.js)은 「쓸 내용이 하나도 없는가」만 코드로 본다. 「병원비 기안문 만들어줘」처럼 내용은
 * 있지만 날짜·금액 같은 사실이 빠진 요청은 그대로 초안이 되어 「(추후 입력)」 빈칸이 남았다. 무엇이 빠졌는지는 양식과
 * 요청을 함께 읽어야 알 수 있으므로, 초안을 쓰는 모델이 판정한다: 사실이 모자라면 칸 대신 묻는 블록 하나만 낸다.
 * 묻는 것은 한 번뿐이다. 앞 답이 이 물음(FILING_ASK_TAIL)이면 다시 묻지 않고 「견본으로」라도 쓴다.
 * 바깥 AI(AI 작업 요청)는 자기 앱에서 직접 되묻게 하므로(alter/aiTask/kinds.js) 이 규칙을 싣지 않는다.
 */
import { kindOf, kindsOf } from "../alter/core/sayLine.js";
import crypto from "crypto";
import { FILING_ASK_TAIL, FILING_SAMPLE_OPTION } from "../alter/tools/lib/filingAsk.js";
import { lastAssistantText } from "../alter/agent/historyText.js";
import { taskRequest } from "../alter/routing/rules/taskRequest.js";
import { isStampName } from "./docForm/cells.js";

const ASK_OPEN = "<<<ASK>>>";
const ASK_CLOSE = "<<<END_ASK>>>";
const MAX_ITEMS = 5;

/** 앞 답이 이 물음(또는 재료 계약의 물음)이었는가. 그러면 이번 말은 그 답이라 다시 묻지 않는다. */
export const askAlreadyAnswered = (priorAnswer = "") => String(priorAnswer || "").includes(FILING_ASK_TAIL);

/** 칩 길: 대화의 마지막 답이 되묻기였는가. */
export const askAnsweredIn = (history) => askAlreadyAnswered(lastAssistantText(history));

/** 「견본으로 먼저 써 줘」를 고른 답이면 초안에 붙일 말. 견본도 말에 없는 사실은 빈칸으로 둔다(#2291 재검증 3). */
export const SAMPLE_NOTE = "(견본으로 쓰되, 말에 없는 사실은 지어내지 말고 「(날짜)」「(금액)」처럼 괄호 빈칸으로 두세요.)";

/**
 * 물음에 답한 말과 처음 요청을 합친 요청. 답에 처음 요청이 없으면 앞에 붙인다(#2291 재검증 2: 답만 쓴 초안에서 「병원비」가 사라짐).
 * @param {string} first 처음 요청까지 거슬러 합친 요청(taskRequest)
 * @param {string} request 이번 요청(모델이 적은 request이거나 사용자 말)
 */
export const answeredRequest = (first = "", request = "") => {
  const head = String(first || "").trim();
  const now = String(request || "").trim();
  const merged = !head || now.includes(head) ? now : head.includes(now) ? head : `${head}\n${now}`;
  return merged.includes(FILING_SAMPLE_OPTION) ? `${merged}\n${SAMPLE_NOTE}` : merged;
};

/** 칩 길: 물음에 답만 온 말이면 처음 요청과 합친다(에이전트 길은 formResponseDraftTarget.js가 같은 일을 한다). */
export const answeredMessage = (message, history) => (askAnsweredIn(history) ? answeredRequest(taskRequest(message, history), message) : String(message || ""));

/** 이번 초안에서 먼저 묻기를 쓸까: Alter가 쓰는 초안이고, 이미 물은 뒤가 아니다. */
export const asksFirst = (context = {}) => !context.aiTaskHandoff && !context.askAnswered;

/** 초안 모델에 주는 규칙(asksFirst일 때만). */
export const ASK_FIRST_RULE = `## 먼저 묻기 (위 출력 형식보다 먼저 판정)
- 「양식」의 칸 이름이 요구하는 사실(날짜·대상·금액·까닭 등)이 「응답자 요청」「첨부·참고 자료」「현재 응답」 어디에도 없으면 지어내거나 「(추후 기재)」 같은 빈칸 표시로 채우지 말고, FIELD 블록 대신 아래 블록 하나만 출력하세요.
${ASK_OPEN}
- 빠진 사실 하나(한 줄에 하나, ${MAX_ITEMS}개까지)
${ASK_CLOSE}
- 작성 지침이나 학교 규칙에만 있고 칸 이름에는 없는 사실(구입 방법·업체 등)은 묻지 말고, 그 내용을 뺀 채 쓰세요.
- 결재란의 직책 옆 이름과 시행·접수 번호는 결재가 돌면서 채워지는 칸입니다. 묻지 말고 비워 두세요.
- 사실이 충분하거나 양식이 따로 사실을 요구하지 않으면 이 블록을 쓰지 말고 바로 FIELD 블록을 쓰세요.`;

const PASS_MARK = "<<<AGENT>>>";

/**
 * 응답 스킬이 먼저 쓰는 턴(routes/alterTurnSkill.js filingFirst)에만 싣는 규칙. 말에 다 적어 준 품의도 에이전트가 material로 옮기게 하느라
 * 14 Alt가 들었다(바로 쓰면 0.5, 2026-12-30 sk-resp-proposal). 찾아볼 것이 있는지는 말의 뜻이라 쓰는 모델이 가른다.
 */
export const PASS_RULE = `## 넘기기 (무엇보다 먼저 판정)
- 「응답자 요청」이 이 화면에 없는 자료(지난 글, 다른 문서·파일, 일정, 명단, 기록, 인터넷)를 찾아 읽으라고 하거나, 이 양식의 칸을 채우는 일이 아니면 다른 말 없이 ${PASS_MARK} 한 줄만 출력하세요.
- 요청에 적힌 내용으로 쓸 수 있으면 넘기지 마세요. 빠진 사실은 넘길 까닭이 아닙니다.`;

/** 이번 초안에 실을 앞선 규칙: 넘기기(먼저 쓰는 턴만)와 먼저 묻기. */
export const firstRules = (context = {}) => [context.mayPass ? PASS_RULE : "", asksFirst(context) ? ASK_FIRST_RULE : ""].filter(Boolean).join("\n\n");

/** 스킬이 에이전트에게 넘겼는가. */
export const passesToAgent = (text = "") => String(text || "").includes(PASS_MARK);

const askedItems = (text = "") => {
  const src = String(text || "");
  const start = src.indexOf(ASK_OPEN);
  if (start < 0) return null;
  const end = src.indexOf(ASK_CLOSE, start);
  const body = src.slice(start + ASK_OPEN.length, end < 0 ? undefined : end);
  const items = body
    .split("\n")
    .map((line) => line.replace(/^\s*[-*•\d.)]+\s*/, "").trim())
    .filter((line) => line && line.length <= 80);
  return items.length ? items : null;
};

/** 모델 답에 묻는 블록이 있으면 빠진 사실 목록, 없으면 null. 결재선에 서는 사람 이름은 묻지 않는다. */
export const readAskFirst = (text = "") => {
  const items = (askedItems(text) || []).filter((item) => !isStampName(item)).slice(0, MAX_ITEMS);
  return items.length ? items : null;
};

/** 결재선 이름만 물었는가. 물을 것이 없는데 초안도 없으니 묻기 규칙을 빼고 다시 쓴다(2026-12-31 스킬 측정: 담당자·부장·교감·교장 이름을 되물음). */
export const asksNothing = (text = "") => Boolean(askedItems(text)) && !readAskFirst(text);

/**
 * 묻는 결과(초안 없음). 글 끝은 FILING_ASK_TAIL이라 다음 턴에 다시 묻지 않고, 되묻기 카드는 재료 계약과 같은 모양이다.
 * @returns {{ text: string, ask: object }}
 */
export const askFirstReply = (items, formTitle = "") => {
  const title = String(formTitle || "").trim().slice(0, 40);
  const text = `${title ? `「${title}」에 ` : ""}쓸 사실이 더 필요해요.\n${items.map((item) => `- ${item}`).join("\n")}\n${FILING_ASK_TAIL}`;
  return {
    text,
    ask: {
      id: crypto.randomBytes(8).toString("hex"),
      question: text,
      options: [{ label: FILING_SAMPLE_OPTION, description: "빈칸은 표시해 둡니다", ...kindsOf({ label: kindOf("read.ask.sample"), description: kindOf("read.ask.sampleDesc") }) }],
      multiple: false,
      allowText: true,
      decideForMe: false,
    },
  };
};
