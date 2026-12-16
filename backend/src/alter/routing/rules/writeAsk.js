/**
 * 확인 카드를 만들기 전에 돌려보낼 까닭(tools/writeConfirm.js proposeWrite가 본다).
 *  - 이 도구가 하지 않는 일(notFor.js, #797)
 *  - 보여 달라고만 한 말에 새로 만드는 카드(#1189)
 * notFor.js와 intent.js를 같이 쓰므로 따로 둔다(intent → 업무 스킬 → notFor 순환을 피함).
 */

import { asksToShowOnly } from "./intent.js";
import { notForSummary, unsupportedAsks } from "./notFor.js";

/**
 * 바꾸거나 만들라는 낱말(띄어쓰기를 지우고 찾는다). 「보여 줘·알려 줘」와 함께 있어도 이 말이 있으면 만들기를 막지 않는다.
 * 정규식 대신 낱말 목록으로 본다.
 */
const CHANGE_WORDS = Object.freeze([
  "만들", "만드", "작성", "써서", "쓰고", "써줘", "써주", "새로", "추가", "등록", "생성", "개설", "올려", "올리",
  "게시", "복제", "복사", "보내", "바꿔", "바꾸", "옮겨", "지워", "지우", "삭제", "넣어", "넣고", "저장", "열어",
]);

/**
 * 보여 달라고만 한 말에 새로 만드는 카드(#1189 13라운드). 보드 화면에서 「이 학교 보드 목록을 이름과 글 수까지
 * 표로 보여줘」에 모델이 목록은 주지 않고 「새 보드로 만듭니다」 카드를 냈다. 만들기(action create)만 막는다:
 * 「내일 3시에 알려줘」 같은 리마인더(create_reminder)는 action이 없어 걸리지 않는다.
 */
const createsOnShowOnly = (input, message) => {
  if (String(input?.action || "") !== "create" || !asksToShowOnly(message)) return false;
  const flat = String(message || "").replace(/\s+/g, "");
  return !CHANGE_WORDS.some((word) => flat.includes(word));
};

/** 카드를 만들기 전에 돌려보낼 까닭(이 도구가 하지 않는 일, 보여 달라고만 한 말의 만들기). 없으면 null. */
export const writeAskRefusal = (tool, message, input, pageContext = null) => {
  const says = unsupportedAsks(tool, message, pageContext);
  if (says.length) return { summary: notForSummary(tool, says), error: "NOT_THIS_TOOL", readOnly: true };
  if (!createsOnShowOnly(input, message)) return null;
  return {
    summary: "사용자는 이미 있는 것을 보여 달라·알려 달라고만 했습니다. 새로 만드는 카드를 만들지 않았습니다. 읽기 도구(예: search_school_data)로 찾아 그 내용으로 답하세요.",
    error: "NOT_ASKED",
    readOnly: true,
  };
};
