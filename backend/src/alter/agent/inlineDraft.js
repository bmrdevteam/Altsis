/**
 * 짧은 글은 문서 카드가 아니라 답 자체다. "송년 인사 문자 한 줄만"에 문서 카드(미리보기·PDF)가 생기면
 * 사용자는 카드를 열어 복사해야 한다(2026-12-11 실측). 모델이 문서 도구를 불렀더라도, 요청이 짧은 꼴을 정했고
 * 문서 종류를 말하지 않았으며 본문이 짧으면 코드가 답으로 옮긴다.
 */

import { splitDocMark, wantsInAnswer } from "../core/draftEdit.js";
import { isBriefRequest } from "../core/docContracts.js";
import { savesToDrive } from "../core/driveSave.js";
import { asksToWrite, isQuestionWithoutWriting, namesDocumentKind, postsToBoard } from "../routing/rules/intent.js";
import { proseField } from "../core/webPage.js";

export const INLINE_DRAFT_MAX = 300;

/** 답으로 옮길 본문. 옮기지 않으면 null. 고치던 문서(prior)가 있으면 「인사말은 한 줄만」이어도 카드로 둔다: 거두면 다음 말이 고친 문서를 못 찾는다(ch-10b·11c). */
export const inlineShortDraft = (draft, message, prior = "") => {
  // 문서 말고 답에 써 달라고 했는데 문서 도구를 불렀으면 길이와 상관없이 답으로 옮긴다.
  if (wantsInAnswer(message) && proseField(draft) === "content" && !draft.earlier?.length) return String(draft.content || "").trim() || null;
  if (prior || proseField(draft) !== "content" || draft.earlier?.length) return null;
  const content = String(draft.content || "").trim();
  if (!content || content.length > INLINE_DRAFT_MAX) return null;
  if (!isBriefRequest(message) || namesDocumentKind(message) || savesToDrive(message)) return null;
  return content;
};

// 글 자체가 아니라 글에 대한 말: "이렇게 보내 보세요:", "원하시면 고쳐 드릴게요", 묻는 말.
const ABOUT_MESSAGE = /보내\s*보세요|써\s*보세요|어떠세요|어떨까요|예시|원하시면|드릴게요|드릴까요|고쳐|다듬|바꿔|아래|다음과\s*같|:\s*$|[?？]\s*$/m;

/**
 * 짧은 글 요청에 모델이 문서 도구 없이 글을 답으로 바로 준 경우, 그 답이 보낼 글 자체인가.
 * 같은 "문자 한 줄"이 어떤 때는 문서 도구를 거쳐 발신이 붙고, 어떤 때는 답으로 바로 와 발신이 빠졌다
 * (2026-12-11 6차 측정). 두 길이 같은 손질(withSender)을 받게 하려고 본다.
 * 글에 대한 말·목록·인용·질문이 섞였으면 글 자체가 아니다.
 */
export const isMessageBodyAnswer = (text, message) => {
  const body = String(text || "").trim();
  if (!body || body.length > INLINE_DRAFT_MAX) return false;
  if (!isBriefRequest(message) || namesDocumentKind(message) || savesToDrive(message)) return false;
  if (/^\s*(?:[-*>#|]|\d+\.)/m.test(body) || /["“”「」]/.test(body)) return false;
  return !ABOUT_MESSAGE.test(body);
};

/**
 * 반대 방향: 문서를 써 달라는 요청에 모델이 문서 도구를 부르지 않고 문서 본문을 답에 통째로 쓴 경우.
 * 수업 계획안이 문서 카드(미리보기·PDF) 없이 채팅 답으로만 나와 옮겨 쓸 곳이 없었다(2026-12-17 기준선 r7·r8).
 * 저가 모델은 같은 요청에서 어떤 때는 도구를 부르고 어떤 때는 답에 바로 쓴다. 결과 꼴은 요청 종류와 본문 모양으로
 * 코드가 정한다: 문서 종류를 말하고 쓰라고 한 요청이고, 답이 제목 줄을 둘 넘게 가진 긴 마크다운이면 문서 초안으로 옮긴다.
 */
export const DOC_FROM_ANSWER_MIN = 400;
const FENCE = "```";
const TITLE_MAX = 120;

const unfence = (text) => {
  const body = String(text || "").trim();
  if (!body.startsWith(FENCE) || !body.endsWith(FENCE) || body.length <= FENCE.length * 2) return body;
  const firstBreak = body.indexOf("\n");
  if (firstBreak < 0) return body;
  return body.slice(firstBreak + 1, body.length - FENCE.length).trim();
};

const headingText = (line) => line.replace(/^#+/, "").trim();

const TO_USER = "확인해 주세요.";
/** 제목과 첫 갈래 사이에 사용자에게 한 말(「먼저 확인할 점이 있습니다 … 확인해 주세요.」). 문서에 남기면 그대로 배포된다(2026-12-26 teacher tc-test-rubric). */
const splitNote = (content) => {
  const blocks = content.split("\n\n");
  const first = blocks.findIndex((block, i) => i > 0 && block.trim().startsWith("#"));
  if (!blocks[0].trim().startsWith("#") || blocks[0].includes("\n") || first < 2) return { content, note: "" };
  const notes = blocks.slice(1, first).filter((block) => block.trim().endsWith(TO_USER));
  return { content: blocks.filter((block, i) => i >= first || !notes.includes(block)).join("\n\n"), note: notes.join("\n\n") };
};

/** 답을 옮길 문서 초안({ title, content, note }). 옮기지 않으면 null. */
export const answerAsDocument = (text, message) => {
  const request = String(message || "");
  if (wantsInAnswer(request)) return null;
  if (!namesDocumentKind(request) || !asksToWrite(request) || postsToBoard(request) || isQuestionWithoutWriting(request)) return null;
  const content = unfence(text);
  if (content.length < DOC_FROM_ANSWER_MIN) return null;
  const headings = content.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("#") && headingText(line));
  if (headings.length < 2) return null;
  const title = headingText(headings.find((line) => line.startsWith("# ")) || headings[0]).slice(0, TITLE_MAX);
  return { title, ...splitNote(content) };
};

const ASKS_BACK = "알려 주세요.";
const OFFERS = "드리겠습니다.";
/**
 * 답에 대화 기록의 머리 줄(「[작성한 문서「…」]」)을 흉내 내 쓴 것을 치운다. 머리 줄 앞은 사용자에게 한 말, 뒤는 문서다. 가르지 않고
 * 답을 통째로 문서로 옮기자 학부모 안내문 본문에 채팅 말과 머리 줄이 그대로 들어갔다(2026-12-27 teacher19 tc-doc-keep-values).
 * @param {string} text 답 글
 * @param {boolean} hasCard 이 턴이 이미 카드를 냈는가. 냈으면 뒤에 옮겨 적은 본문은 버린다.
 * @returns {{ text: string, doc: { title: string, content: string } | null } | null} 머리 줄이 없으면 null
 */
export const withoutDocMark = (text, hasCard) => {
  const mark = splitDocMark(text);
  if (!mark) return null;
  if (mark.after.length < DOC_FROM_ANSWER_MIN) return { text: [mark.before, mark.after].filter(Boolean).join("\n\n"), doc: null };
  if (hasCard && mark.before) return { text: mark.before, doc: null };
  if (hasCard || mark.web || !mark.title) return { text: mark.after, doc: null };
  const blocks = mark.after.split("\n\n");
  const last = blocks[blocks.length - 1].trim();
  const offer = blocks.length > 1 && last.includes(ASKS_BACK) && last.endsWith(OFFERS) ? last : ""; // 문서 끝에 이어 쓴, 사용자에게 한 말
  return { text: [mark.before, offer].filter(Boolean).join("\n\n"), doc: { title: mark.title.slice(0, TITLE_MAX), content: (offer ? blocks.slice(0, -1) : blocks).join("\n\n").trim() } };
};
