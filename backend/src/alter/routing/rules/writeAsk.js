/**
 * 확인 카드를 만들기 전에 돌려보낼 까닭(tools/writeConfirm.js proposeWrite가 본다).
 *  - 이 도구가 하지 않는 일(notFor.js, #797)
 *  - 보여 달라고만 한 말에 새로 만드는 카드(#1189)
 *  - 되돌릴 수 없는 지우기를 사용자가 말하지 않은 카드(#1159: 보드 지우기, 기록 항목 완전 삭제)
 *  - 그날·그 기간을 보여·정리해 달라고만 한 말의 저장·설정 카드(daybrief2 r1)
 * notFor.js와 intent.js를 같이 쓰므로 따로 둔다(intent → 업무 절차 → notFor 순환을 피함).
 */

import { dayShowRest } from "./dayAsk.js";
import { asksToChange, asksToShowOnly } from "./intent.js";
import { notForSummary, unsupportedAsks } from "./notFor.js";

/**
 * 보여 달라고만 한 말에 새로 만드는 카드(#1189 13라운드). 보드 화면에서 「이 학교 보드 목록을 이름과 글 수까지
 * 표로 보여줘」에 모델이 목록은 주지 않고 「새 보드로 만듭니다」 카드를 냈다. 만들기(action create)만 막는다.
 * 만들라는 말이 함께 있는지는 intent.js asksToShowOnly 하나가 본다(#2332: 따로 두던 낱말 목록에 「잡고」가 없었다).
 * 「내일 3시에 알려줘」 같은 리마인더(create_reminder)는 action이 없어 걸리지 않는다.
 */
const createsOnShowOnly = (input, message) => String(input?.action || "") === "create" && asksToShowOnly(message);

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

/**
 * 되돌릴 수 없는 지우기 카드: 사용자 말에 그 지우기가 있어야 만든다. 모델이 더 큰 대상으로 바꿔 부른 카드를 막는다.
 * 낱말로 본 판정이라 다른 언어의 부탁은 놓친다. 놓친 말은 사용자 말만 보는 판단기가 한 번 더 본다(tools/lib/askedJudge.js, #2749).
 */
export const destroysUnasked = (tool, input, message) => {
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

const NOT_TO = ["지 마", "지마", "지 말", "지말"];
const NOT_TO_EN = /\b(?:don['’]?t|do not|without changing)\b/i;
/** 하지 말라는 말이 함께 있는가(「7로 바꿔 줘. 아무것도 바꾸지 마」). 빈 계획이 정말 서로 맞지 않는 요청이었는지 가른다. */
export const holdsBack = (message) => NOT_TO.some((word) => String(message || "").includes(word)) || NOT_TO_EN.test(String(message || ""));

const SETTING = "설정";
const GIVEN_ROWS = 3;
/**
 * 여러 줄로 준 자료를 고쳐 달라는 말에 화면 설정을 바꾸는 카드. 「지난해 일정이야. 2027년 표로 바꿔 줘. 요일을 맞추고」에
 * 달력의 「표시할 요일」을 바꾸려 했다(시험판 ch-12d). 수가 든 줄이 셋이 넘으면 자료로 본다.
 */
const setsOnMaterial = (tool, message) =>
  tool?.name === "change_setting" && !String(message || "").includes(SETTING) && String(message || "").split("\n").slice(1).filter((line) => /\d/.test(line)).length >= GIVEN_ROWS;

/**
 * 카드를 만들기 전에 돌려보낼 까닭(이 도구가 하지 않는 일, 보여 달라고만 한 말의 만들기). 없으면 null.
 * destroyAsked: 낱말 목록이 놓친 지우기를 판단기가 「사용자가 시켰다」고 확인했다(tools/lib/askedJudge.js askRefusal만 준다).
 */
export const writeAskRefusal = (tool, message, input, pageContext = null, { destroyAsked = false } = {}) => {
  const says = unsupportedAsks(tool, message, pageContext);
  if (says.length) return { summary: notForSummary(tool, says), error: "NOT_THIS_TOOL", readOnly: true };
  if (!destroyAsked && destroysUnasked(tool, input, message)) {
    return {
      // 이 글은 Alter가 읽는다. 시킨 사람이 알아듣게 까닭과 다시 말하는 법을 준다(#2749: 영어 「Delete the board …」가 까닭 없이 거절됐다).
      summary: "확인 카드를 만들지 않았고 아무것도 지워지지 않았습니다. 사용자의 말에서 이 지우기(보드 자체 지우기, 기록 항목 완전 삭제)를 시킨 부분을 확인하지 못했습니다. 되돌릴 수 없는 일이라 두는 안전장치이고 오류가 아닙니다. 같은 도구를 다시 부르지 마세요. 사용자가 글·댓글·활동 하나나 휴지통 보내기를 부탁했으면 그 대상의 도구를 쓰세요. 사용자가 정말 이 지우기를 부탁했으면 이렇게 알려 주세요: 아직 지워진 것이 없고, 되돌릴 수 없는 일이라 한 번 더 확인이 필요하니, 무엇을 지울지 한 문장으로 다시 말해 주면(대상 이름과 「보드를 지워 줘」·「완전히 삭제해 줘」처럼 할 일) 확인 카드를 만든다고.",
      error: "NOT_ASKED",
      readOnly: true,
    };
  }
  if (setsOnMaterial(tool, message)) {
    return {
      summary: "사용자는 화면 설정이 아니라 이번 말에 준 자료를 고쳐 달라고 했습니다. 설정 카드는 만들지 않았습니다. 설정 이야기는 하지 말고, 준 자료로 부탁한 결과(표나 글)를 만들어 답하세요.",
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
