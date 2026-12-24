/**
 * 화면 글 틀(sayings.js) 가운데 확인 카드(쓰기 도구)의 요약·주석·값: 학기·학교 설정(양식·평가 항목·강의실·교과목·목표·링크·학교 AI)과 구글 캘린더.
 * 열쇠는 프런트 사전 `alter` 영역의 키와 같고 틀은 그 ko 사전 글과 같은 글자다(tools/__tests__/sayings.test.js).
 * 조사가 갈리는 문장은 sayAs·sayParts로 종류만 붙인다 — 여기의 글은 대표 문장이다. No domain imports.
 */
export const SCHOOL_SAYINGS = {
  // 학기 관리: 양식 지정·평가 항목·강의실·교과목
  "say.summary.seasonForm.timetable": { ko: "{{season}} 시간표 양식을 「{{title}}」(으)로 지정합니다(지금 {{was}}).", en: "Set the timetable form of {{season}} to “{{title}}” (now: {{was}})." },
  "say.summary.seasonForm.syllabus": { ko: "{{season}} 강의계획서 양식을 「{{title}}」(으)로 지정합니다(지금 {{was}}).", en: "Set the syllabus form of {{season}} to “{{title}}” (now: {{was}})." },
  "say.note.seasonFormLocked": { ko: "이 학기에 이미 입력된 내용이 있으면 서버가 바꾸지 않습니다.", en: "If this season already has entered content, the server does not change it." },
  "say.summary.seasonEvalItems": { ko: "{{season}} 평가 항목을 바꿉니다.", en: "Change the evaluation items of {{season}}." },
  "say.note.evalItemsAfter": { ko: "바꾼 뒤 항목 {{n}}개: {{list}}.", en: "Items after the change ({{n}}): {{list}}." },
  "say.note.evalItemsLock": { ko: "평가 입력이 시작되면 다시 바꿀 수 없습니다.", en: "Once evaluation entry starts, they cannot be changed again." },
  "say.summary.seasonListAdd.classroom": { ko: "{{season}} 강의실에 {{n}}개({{list}})를 더합니다.", en: "Add classrooms to {{season}} ({{n}}): {{list}}." },
  "say.summary.seasonListAdd.subject": { ko: "{{season}} 교과목에 {{n}}개({{list}})를 더합니다.", en: "Add subjects to {{season}} ({{n}}): {{list}}." },
  "say.note.alreadyThereSkipped": { ko: "이미 있는 {{n}}개는 건너뜁니다.", en: "Already there, so skipped: {{n}}." },
  "say.note.seasonListKept.classroom": { ko: "있던 강의실 {{n}}개는 그대로입니다.", en: "The existing classrooms stay as they are ({{n}})." },
  "say.note.seasonListKept.subject": { ko: "있던 교과목 {{n}}개는 그대로입니다.", en: "The existing subjects stay as they are ({{n}})." },
  "say.summary.seasonListRemove.classroom": { ko: "{{season}} 강의실에서 {{n}}개({{list}})를 지웁니다. 남는 강의실 {{left}}개.", en: "Delete classrooms from {{season}} ({{n}}): {{list}}. Classrooms left: {{left}}." },
  "say.summary.seasonListRemove.subject": { ko: "{{season}} 교과목에서 {{n}}개({{list}})를 지웁니다. 남는 교과목 {{left}}개.", en: "Delete subjects from {{season}} ({{n}}): {{list}}. Subjects left: {{left}}." },
  "say.summary.seasonListRename.classroom": { ko: "{{season}} 강의실 이름을 바꿉니다: {{list}}.", en: "Rename classrooms of {{season}}: {{list}}." },
  "say.summary.seasonListRename.subject": { ko: "{{season}} 교과목 이름을 바꿉니다: {{list}}.", en: "Rename subjects of {{season}}: {{list}}." },
  "say.note.seasonListUsed.classroom": { ko: "이 강의실을 쓰는 수업 {{n}}개: {{list}}. 그 수업에 적힌 강의실 이름은 예전 그대로 남습니다(화면에서 바꿀 때와 같음).", en: "Courses using this classroom ({{n}}): {{list}}. The classroom name written in those courses stays as before (same as changing it on screen)." },
  "say.note.seasonListUsed.subject": { ko: "이 교과목을 쓰는 수업 {{n}}개: {{list}}. 그 수업에 적힌 교과목 이름은 예전 그대로 남습니다(화면에서 바꿀 때와 같음).", en: "Courses using this subject ({{n}}): {{list}}. The subject name written in those courses stays as before (same as changing it on screen)." },
  // 구글 캘린더 일정 추가
  "say.summary.googleEventAdd": { ko: "구글 캘린더({{account}})에 「{{title}}」 ({{when}}) 일정을 추가합니다.", en: "Add the event “{{title}}” ({{when}}) to Google Calendar ({{account}})." },
  "say.summary.googleEventAddPlain": { ko: "구글 캘린더에 「{{title}}」 ({{when}}) 일정을 추가합니다.", en: "Add the event “{{title}}” ({{when}}) to Google Calendar." },
  "say.part.location": { ko: "장소: {{place}}", en: "Location: {{place}}." },
  "say.part.memo": { ko: "메모: {{memo}}.", en: "Memo: {{memo}}." },
  "say.value.itemsWithResponses": { ko: "{{n}}개(응답 {{responses}}건)", en: "{{n}} (responses: {{responses}})" },
  // 학교 링크·학교 AI·AI 라이브러리 카드의 바뀜 값(#2749 시험 321)
  "say.summary.linkAdd": { ko: "「{{title}}」({{url}}) 링크를 {{at}}번째에 더합니다.", en: "Add the link “{{title}}” ({{url}}) at position {{at}}." },
  "say.summary.linkRemove": { ko: "{{at}}번째 「{{title}}」({{url}}) 링크를 지웁니다.", en: "Delete link {{at}}, “{{title}}” ({{url}})." },
  "say.summary.linkMove": { ko: "「{{title}}」 링크를 {{from}}번째에서 {{at}}번째로 옮깁니다.", en: "Move the link “{{title}}” from position {{from}} to {{at}}." },
  "say.summary.linkEdit": { ko: "{{at}}번째 링크를 「{{was}}」({{wasUrl}}) → 「{{title}}」({{url}})(으)로 고칩니다.", en: "Change link {{at}} from “{{was}}” ({{wasUrl}}) to “{{title}}” ({{url}})." },
  "say.value.noLinks": { ko: "링크 없음", en: "No links" },
  "say.summary.skillItemsLink": { ko: "{{label}} 스킬에 {{titles}} 항목을 연결합니다.", en: "Link to the {{label}} skill: {{titles}}." },
  "say.summary.skillItemsUnlink": { ko: "{{label}} 스킬에 {{titles}} 항목을 연결에서 뺍니다.", en: "Unlink from the {{label}} skill: {{titles}}." },
  "say.value.skillItemsLink": { ko: "{{titles}} 연결합니다", en: "Link: {{titles}}" },
  "say.value.skillItemsUnlink": { ko: "{{titles}} 연결에서 뺍니다", en: "Unlink: {{titles}}" },
  "say.value.noLinkedItems": { ko: "연결 항목 없음", en: "No linked items" },
  "say.summary.aiRoleDefault.allowed": { ko: "{{role}} 역할 기본값을 허용으로 바꿉니다.", en: "Change the AI default for the {{role}} role to allowed." },
  "say.summary.aiRoleDefault.blocked": { ko: "{{role}} 역할 기본값을 비허용으로 바꿉니다.", en: "Change the AI default for the {{role}} role to not allowed." },
  "say.summary.aiExceptionRemove": { ko: "{{names}}의 AI 예외를 지웁니다(역할 기본값을 따름).", en: "Remove the AI exception for {{names}} (they follow the role default)." },
  "say.summary.aiException.allowed": { ko: "{{names}}을(를) AI 예외 허용으로 지정합니다.", en: "Set an AI exception for {{names}}: allowed." },
  "say.summary.aiException.blocked": { ko: "{{names}}을(를) AI 예외 비허용으로 지정합니다.", en: "Set an AI exception for {{names}}: not allowed." },
  "say.note.aiExceptionSkipped": { ko: "{{names}}은(는) 그대로입니다.", en: "Unchanged: {{names}}." },
  "say.value.libraryPromote": { ko: "교사 공유 → 학교 공식", en: "Teacher-shared → Official school item" },
  "say.word.libKind.instruction": { ko: "지침", en: "Guideline" },
  "say.word.libKind.learning": { ko: "학습정보", en: "Learning material" },
};
