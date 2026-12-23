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
  // 날짜 값: at·to는 시각(ISO), until은 끝 시각(ISO, 시:분만 그린다), day·dayTo는 날짜(YYYY-MM-DD). 화면이 그 언어로 그린다.
  "say.value.allDay": "{{day}} 종일",
  "say.value.allDayRange": "{{day}} ~ {{dayTo}} 종일",
  "say.value.timeRange": "{{at}} ~ {{until}}",
  "say.value.atRange": "{{at}} ~ {{to}}",
  "say.value.schoolEventOnce": "학교 일정, 이 회차만",
  "say.value.personalEventOnce": "개인 일정, 이 회차만",
  "say.value.emptied": "(비움)",
  "say.value.none": "(없음)",
  // 확인 카드 주석(표 아래 사실 문단)의 조각. 겹침·되돌릴 수 없음처럼 누르기 전에 봐야 할 사실이다.
  "say.note.noClash": "이 시간에 겹치는 다른 일정은 없습니다.",
  "say.note.clash": "이 시간과 겹치는 일정: {{list}}.",
  "say.note.clashMore": "이 시간과 겹치는 일정: {{list}} 외 {{n}}건.",
  "say.note.similar": "이 가운데 「{{title}}」은(는) 이름이 비슷해 같은 일정일 수 있습니다. 같은 일정이면 새로 넣지 말고 그 일정의 시각을 고치면 됩니다.",
  "say.note.dayEvents": "이 날 학교 일정: {{list}}.",
  "say.note.batchClash": "이 카드에 함께 담긴 일정과 시간이 겹칩니다: {{list}}.",
  "say.note.batchClashMore": "이 카드에 함께 담긴 일정과 시간이 겹칩니다: {{list}} 외 {{n}}건.",
  "say.note.schoolEvent": "학교 일정이라 이 학교 사람 모두의 캘린더에 보입니다. 학교 전체 알림은 보내지 않습니다.",
  "say.note.noCategory": "「{{name}}」 분류가 없어 분류 없이 넣습니다.",
  "say.note.duplicateEvent": "같은 시각에 같은 이름의 개인 일정이 이미 있습니다. 한 번 더 넣으려면 카드를 누르세요.",
  "say.note.occurrenceEdited": "반복 일정에서 이 회차는 빠지고, 바뀐 값으로 일정 한 건이 됩니다. 다른 회차는 그대로입니다.",
  "say.note.seriesChanges": "반복 전체가 바뀝니다.",
  "say.note.occurrenceRemoved": "이 회차만 반복에서 빠집니다. 다른 회차는 그대로입니다.",
  "say.note.seriesDeleted": "반복 일정의 모든 회차가 지워집니다. 지운 일정은 되살릴 수 없습니다.",
  "say.note.eventDeleted": "지운 일정은 되살릴 수 없습니다.",
  "say.note.reminderDeleted": "지운 리마인더는 되살릴 수 없습니다.",
  "say.note.boardDeleted": "보드를 지우면 글·활동·응답과 활동 마감 일정이 함께 지워지고 되돌릴 수 없습니다. 보드 채팅방은 닫힙니다.",
  "say.note.courseDeleted": "지운 수업은 되돌릴 수 없습니다.",
  "say.note.recordsPurged": "완전 삭제는 되돌릴 수 없습니다. 지운 학생 기록은 복원할 수 없습니다.",
  "say.note.startAfterSchool": "시작 시각은 학교 시간표의 {{label}} 시작입니다.",
  "say.note.startAfterRegular": "시작 시각은 학교 시간표의 {{label}}({{end}} 끝) 다음입니다.",
  "say.note.timeFromTimetable": "시각은 학교 시간표의 {{label}}({{start}}~{{end}})입니다.",
  "say.note.reminderAsTodo": "Altsis에는 따로 적는 할 일 목록이 없어 리마인더로 넣습니다. 캘린더의 리마인더 목록과 알림 화면에서 보고 완료 표시할 수 있습니다(보드 「할 일」은 양식·결재·채점에서 저절로 모이는 목록입니다).",
  "say.note.reminderTimeChosen": "알림 시각을 말하지 않아 따로 정했습니다({{time}}). 다른 시각이 좋으면 알려 주세요.",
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
