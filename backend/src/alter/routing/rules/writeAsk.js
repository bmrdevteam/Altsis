/**
 * 확인 카드를 만들기 전에 돌려보낼 까닭(tools/writeConfirm.js proposeWrite가 본다).
 *  - 이 도구가 하지 않는 일(notFor.js, #797)
 *  - 보여 달라고만 한 말에 새로 만드는 카드(#1189)
 *  - 되돌릴 수 없는 지우기를 사용자가 말하지 않은 카드(#1159: 보드 지우기, 기록 항목 완전 삭제)
 *  - 그날·그 기간을 보여·정리해 달라고만 한 말의 저장·설정 카드(daybrief2 r1)
 * notFor.js와 intent.js를 같이 쓰므로 따로 둔다(intent → 업무 스킬 → notFor 순환을 피함).
 */

import { dayShowRest } from "./dayAsk.js";
import { asksToChange, asksToShowOnly } from "./intent.js";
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

/**
 * 보드 자체를 지우라는 말(#1317에서 「못 하는 일」로 쓰던 판정을 skills/work/skills.js에서 옮김). 보드 이름을 따옴표로 적고
 * 「글·활동까지」를 붙여도 보드 지우기다. 글·댓글·활동·구성원을 지우는 말은 보드 지우기가 아니다.
 */
const BOARD_DELETE = /(보드|게시판)[」』"'\]]?\s*(을|를|자체|전체)?[^.?!\n]{0,40}?(삭제|지워|지우|없애)/;
const NOT_BOARD_DELETE =
  /(글|댓글|게시글|게시물|공지|활동|문항|응답|설명|이름|사진|파일|첨부|채팅|메시지)\s*(을|를|만|은|는)?\s*(다\s*|모두\s*)?(삭제|지워|지우|없애)|구성원|글쓴이|명단|멤버/;
export const asksBoardDelete = (message = "") => BOARD_DELETE.test(String(message || "")) && !NOT_BOARD_DELETE.test(String(message || ""));

/** 휴지통에서 아주 지우라는 말. 그냥 「지워 줘」는 휴지통 보내기다. 낱말 목록으로 본다. */
const PURGE_WORDS = Object.freeze(["완전", "영구", "휴지통에서삭제", "휴지통에서지", "휴지통비", "되돌릴수없게"]);
export const asksPurge = (message = "") => {
  const flat = String(message || "").replace(/\s+/g, "");
  return PURGE_WORDS.some((word) => flat.includes(word));
};

/** 되돌릴 수 없는 지우기 카드: 사용자 말에 그 지우기가 있어야 만든다. 모델이 더 큰 대상으로 바꿔 부른 카드를 막는다. */
const destroysUnasked = (tool, input, message) => {
  if (tool?.name === "delete_board") return !asksBoardDelete(message);
  if (tool?.name === "manage_record_form" && input?.action === "purge") return !asksPurge(message);
  return false;
};

/**
 * 그날·그 기간의 수업·일정·할 일을 보여·정리해 달라고만 한 말(daybrief2 r1, 2026-12-17). 「12월 22일 화요일 일정 정리해 줘」에
 * 모델이 정리 뒤 「일정 주간 보기 표시 요일: 일~토 → 월~금」 설정 카드를 냈다: 「정리」가 쓰기 말로 읽혀 설정 바꾸기가 열려 있었다.
 * 보여 달라는 부분을 뺀 나머지에 쓰기·저장·바꾸기 말이 있을 때만(「정리해서 보드에 올려 줘」) 카드를 만든다. 도구마다가 아니라 모든 쓰기 카드에 같다.
 * 하루 정리를 읽은 뒤에는 쓰기 도구를 목록에서도 뺀다(agent/requiredReads.js answerOnly → services/alterLiveTools.js afterReads).
 */
export const viewsDayOnly = (message) => {
  const rest = dayShowRest(message);
  return rest !== null && !asksToChange(rest);
};

/** 카드를 만들기 전에 돌려보낼 까닭(이 도구가 하지 않는 일, 보여 달라고만 한 말의 만들기). 없으면 null. */
export const writeAskRefusal = (tool, message, input, pageContext = null) => {
  const says = unsupportedAsks(tool, message, pageContext);
  if (says.length) return { summary: notForSummary(tool, says), error: "NOT_THIS_TOOL", readOnly: true };
  if (destroysUnasked(tool, input, message)) {
    return {
      summary: "사용자 말에 이 지우기(보드 자체 지우기, 기록 항목 완전 삭제)가 없습니다. 되돌릴 수 없는 일이라 카드를 만들지 않았습니다. 요청한 대상(글·댓글·활동 하나, 휴지통 보내기)의 도구를 쓰세요.",
      error: "NOT_ASKED",
      readOnly: true,
    };
  }
  if (viewsDayOnly(message)) {
    return {
      summary: "사용자는 그날·그 기간의 수업·일정·할 일을 보여 달라·정리해 달라고만 했습니다. 묻지 않은 저장·설정 카드는 만들지 않았습니다. 읽은 하루 정리로 답하세요.",
      error: "NOT_ASKED",
      readOnly: true,
    };
  }
  if (!createsOnShowOnly(input, message)) return null;
  return {
    summary: "사용자는 이미 있는 것을 보여 달라·알려 달라고만 했습니다. 새로 만드는 카드를 만들지 않았습니다. 읽기 도구(예: search_school_data)로 찾아 그 내용으로 답하세요.",
    error: "NOT_ASKED",
    readOnly: true,
  };
};
