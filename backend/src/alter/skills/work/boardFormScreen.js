/**
 * 보드·활동 화면의 「양식」은 그 화면의 활동이다(#1353 #1412). 업무 스킬 목록(skills.js)은 규칙 동결 대상이라
 * 이 화면 읽기에 딸린 줄은 여기에 둔다.
 */

import { formMeansActivity } from "../../core/formScreen.js";

// 띄어쓰기를 지운 말에서 찾는다(정규식 대신 낱말 목록, #870 래칫).
const FORM_DELETE_WORDS = ["양식", "서식"].flatMap((noun) =>
  ["", "을", "를", "은", "은좀", "을좀", "좀"].flatMap((tail) => ["삭제", "지워", "지우", "없애"].map((verb) => `${noun}${tail}${verb}`))
);

/** 활동 스킬의 못 하는 일: 보드 화면에서 「그 양식 삭제해 줘」는 활동 삭제다. */
export const boardFormDeleteRow = Object.freeze({
  words: FORM_DELETE_WORDS,
  onlyWhen: formMeansActivity,
  label: "보드 화면의 양식(활동) 삭제",
  say: "이 화면의 「양식」은 보드 활동입니다. 활동 삭제는 Alter가 하지 않고 삭제 카드도 만들지 않습니다. 어느 활동인지 이름을 말하지 않았으면 화면 문맥에 보이는 이 보드의 활동 이름을 모두 적어 어느 것인지 물으세요. 지우는 곳은 보드의 활동 목록에서 그 활동 줄 메뉴의 「삭제」입니다. 관리자 양식(시간표·강의계획서 틀) 안내로 답하지 마세요.",
});

/** 관리자 양식 스킬은 보드·활동 화면에서는 관리자 양식을 분명히 말할 때만 연다. */
export const formAdminQuiet = formMeansActivity;
