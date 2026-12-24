/**
 * 화면 글 틀(sayings.js) 가운데 확인 카드(쓰기 도구)의 요약·주석·값: 학기·학교 설정(양식·평가 항목·강의실·교과목·목표·링크·학교 AI)과 구글 캘린더.
 * 열쇠는 프런트 사전 `alter` 영역의 키와 같고 틀은 그 ko 사전 글과 같은 글자다(tools/__tests__/sayings.test.js).
 * 조사가 갈리는 문장은 sayAs·sayParts로 종류만 붙인다 — 여기의 글은 대표 문장이다. No domain imports.
 */
export const SCHOOL_SAYINGS = {
  // 학기 관리: 양식 지정·평가 항목·강의실·교과목
  "say.summary.seasonForm.timetable": "{{season}} 시간표 양식을 「{{title}}」(으)로 지정합니다(지금 {{was}}).",
  "say.summary.seasonForm.syllabus": "{{season}} 강의계획서 양식을 「{{title}}」(으)로 지정합니다(지금 {{was}}).",
  "say.note.seasonFormLocked": "이 학기에 이미 입력된 내용이 있으면 서버가 바꾸지 않습니다.",
  "say.summary.seasonEvalItems": "{{season}} 평가 항목을 바꿉니다.",
  "say.note.evalItemsAfter": "바꾼 뒤 항목 {{n}}개: {{list}}.",
  "say.note.evalItemsLock": "평가 입력이 시작되면 다시 바꿀 수 없습니다.",
  "say.summary.seasonListAdd.classroom": "{{season}} 강의실에 {{n}}개({{list}})를 더합니다.",
  "say.summary.seasonListAdd.subject": "{{season}} 교과목에 {{n}}개({{list}})를 더합니다.",
  "say.note.alreadyThereSkipped": "이미 있는 {{n}}개는 건너뜁니다.",
  "say.note.seasonListKept.classroom": "있던 강의실 {{n}}개는 그대로입니다.",
  "say.note.seasonListKept.subject": "있던 교과목 {{n}}개는 그대로입니다.",
  "say.summary.seasonListRemove.classroom": "{{season}} 강의실에서 {{n}}개({{list}})를 지웁니다. 남는 강의실 {{left}}개.",
  "say.summary.seasonListRemove.subject": "{{season}} 교과목에서 {{n}}개({{list}})를 지웁니다. 남는 교과목 {{left}}개.",
  "say.summary.seasonListRename.classroom": "{{season}} 강의실 이름을 바꿉니다: {{list}}.",
  "say.summary.seasonListRename.subject": "{{season}} 교과목 이름을 바꿉니다: {{list}}.",
  "say.note.seasonListUsed.classroom": "이 강의실을 쓰는 수업 {{n}}개: {{list}}. 그 수업에 적힌 강의실 이름은 예전 그대로 남습니다(화면에서 바꿀 때와 같음).",
  "say.note.seasonListUsed.subject": "이 교과목을 쓰는 수업 {{n}}개: {{list}}. 그 수업에 적힌 교과목 이름은 예전 그대로 남습니다(화면에서 바꿀 때와 같음).",
  // 구글 캘린더 일정 추가
  "say.summary.googleEventAdd": "구글 캘린더({{account}})에 「{{title}}」 ({{when}}) 일정을 추가합니다.",
  "say.summary.googleEventAddPlain": "구글 캘린더에 「{{title}}」 ({{when}}) 일정을 추가합니다.",
  "say.part.location": "장소: {{place}}",
  "say.part.memo": "메모: {{memo}}.",
  "say.value.itemsWithResponses": "{{n}}개(응답 {{responses}}건)",
};
