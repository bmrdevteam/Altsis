/**
 * 기안·품의 쓰기 업무. 「결재」 갈래(skills.js)는 받은 결재를 승인·반려하는 일이라, 낼 기안을 쓰는 말이 어느 갈래도 열지 않아
 * 양식에 채워 내는 도구가 실리지 않았다(2026-12-26 forms 측정: 1/8). 업무 스킬 목록(skills.js)은 규칙 동결 대상이라 파일로 둔다.
 */
import { FILING_WORD_RE } from "../../routing/rules/filingWords.js";
import { defineWorkSkill } from "./defineWorkSkill.js";

export const filingSkill = defineWorkSkill({
  id: "filing",
  name: "기안·품의 쓰기",
  family: "filing",
  when: FILING_WORD_RE,
  pages: [],
  tools: ["submit_form_response", "find_my_form"],
  flow: "기안·품의: 학교 결재 양식에 내용과 결재선을 채워 submit_form_response 확인 카드로 냅니다. 학교에 두루 쓰는 결재 양식이 있으면 이름이 요청과 달라도 그 양식에 냅니다. 새 활동·템플릿·문서를 만들지 않습니다.",
});
