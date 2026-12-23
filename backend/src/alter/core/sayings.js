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
  // 확인 카드를 누른 뒤의 결과 글(도구가 종류를 주지 않았을 때 다른 언어 화면이 쓰는 일반 문구)
  "say.result.saved": "{{title}}: 저장했습니다.",
  "say.result.itemFailed": "{{title}}: 저장하지 못했습니다.",
  "say.result.failed": "저장하지 못했습니다.",
  // 저장 뒤 다시 읽은 결과(tools/lib/verifySaved.js·writeRecheck.js의 문장과 같은 글자)
  "say.check.unconfirmed": "다시 읽어 보니 저장된 내용이 확인되지 않았어요. 화면에서 직접 확인해 주세요.",
  "say.check.unchecked": "저장 뒤 다시 읽지 못해 결과를 확인하지 못했어요. 화면에서 직접 확인해 주세요.",
  "say.check.recheckOk": "다시 확인해 보니 저장한 대로 들어가 있어요.",
  // 저장 결과 글(조사·날짜가 끼는 문장은 sayAs로 종류만 붙인다 — 아래는 대표 문장)
  "say.result.postEdited": "「{{title}}」 글을 고쳤습니다.",
  "say.result.postMoved": "「{{title}}」 글을 「{{board}}」 보드로 옮겼습니다.",
  "say.result.postPublished": "「{{board}}」 보드에 「{{title}}」을(를) 공개 글로 올렸습니다. 보드 구성원이 볼 수 있습니다.",
  "say.result.postDrafted": "「{{board}}」 보드에 「{{title}}」을(를) 비공개 초안으로 올렸습니다. 읽어 보고 공개하면 구성원에게 보입니다.",
  "say.result.commented": "「{{title}}」에 댓글을 달았습니다.",
  "say.result.replied": "「{{title}}」에 답글을 달았습니다.",
  "say.result.boardCreated": "「{{name}}」을(를) 새 보드로 만들었습니다.",
  "say.result.schoolEventAdded": "학교 일정 「{{title}}」을(를) 추가했습니다.",
  "say.result.personalEventAdded": "개인 일정 「{{title}}」을(를) 추가했습니다.",
  // 도구가 만든 되묻기 카드(대상을 고르지 못했을 때). 무엇(보드·양식…)은 한국어 낱말이라 다른 언어 화면은 대표 문장을 쓴다.
  "say.ask.whichOne": "어느 것인지 골라 주세요.",
  "say.ask.matches": "맞는 것이 {{n}}개입니다.",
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
