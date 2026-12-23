/**
 * 서버가 값을 끼워 만드는 화면 글의 한국어 틀(한 곳). No domain imports.
 *
 * 열쇠는 프런트 사전 `alter` 영역의 키와 같고, 틀은 그 ko 사전 글과 같은 글자다
 * (원본은 frontend/src/i18n/locales/ko/alter.json의 `say.*`, tools/__tests__/sayings.test.js가 맞춰 본다).
 * 값은 `{{이름}}` 자리에 끼운다. 여기의 글은 화면 글이다 — Alter에 주는 지시·판별 낱말은 두지 않는다.
 */
export const SAYINGS = {
  // 확인 카드 제목
  "say.title.batchTool": "{{title}} {{n}}건",
  "say.title.batch": "변경 {{n}}건",
  // 확인 카드 항목 이름표
  "say.label.reminderN": "리마인더 {{n}}",
  "say.label.teacherDefault": "교사 기본값",
  "say.label.studentDefault": "학생 기본값",
  // 확인 카드 값
  "say.value.schoolEvent": "학교 일정",
  "say.value.personalEvent": "개인 일정",
  "say.value.reminder": "리마인더",
  // 생각 과정 단계 글
  "say.step.reviewFixed": "검토 · {{n}}곳 고침",
  "say.step.draftProgress": "초안 생성 진행: {{done}}/{{total}}명 완료",
  "say.step.gradeProgress": "채점 초안 진행: {{done}}/{{total}}명 완료",
  // 도구 결과 한 줄(생각 과정의 「도구 이름: …」)
  "say.display.courses": "수업 {{n}}개",
  "say.display.coursesNone": "수업 없음",
  "say.display.coursesTaughtOpened": "내가 가르치는 수업 {{n}}개 · 개설만 한 수업 {{opened}}개(다른 선생님 수업)",
  "say.display.approvals": "결재 대기 {{n}}건",
  "say.display.approvalsNone": "결재 대기 없음",
  "say.display.boardActivities": "보드 활동 {{n}}개",
  "say.display.schoolEventsNone": "학교 일정 없음",
  "say.display.schoolEvents": "학교 일정 {{n}}건",
  "say.display.schoolEventsRoutine": "행사 {{n}}건 · 되풀이 일과 {{routine}}가지",
  "say.display.formUnclear": "어떤 양식인지 확인 필요",
  "say.display.adminForm": "관리자 양식",
  "say.display.formNone": "맞는 양식 없음",
  "say.display.forms": "맞는 양식 {{n}}개",
  "say.display.noScreen": "화면 정보 없음",
};
