/**
 * 화면 글 틀(sayings.js) 가운데 확인 카드(쓰기 도구)의 요약·주석·값: 수업 운영·보드 관리·활동.
 * 열쇠는 프런트 사전 `alter` 영역의 키와 같고 틀은 그 ko 사전 글과 같은 글자다(tools/__tests__/sayings.test.js).
 * 조사가 갈리는 문장은 sayAs·sayParts로 종류만 붙인다 — 여기의 글은 대표 문장이다. No domain imports.
 */
export const CARD_SAYINGS = {
  // 확인 카드 요약: 수업 운영(초대·정원·강의실·이름·교과목·시간·지우기). 「N명」은 영어에서 One/Many로 가른다(프런트 alterUi/say.ts)
  "say.summary.courseInvite": "「{{course}}」에 {{names}} 학생을 수강생으로 초대합니다(지금 {{n}}명 → {{to}}명, 정원 {{limit}}).",
  "say.note.alreadyEnrolled": "이미 수강 중: {{names}}.",
  "say.note.inviteEffects": "학생에게 수업 초대 알림이 가고, 수업 보드가 있으면 보드 구성원으로도 들어갑니다. 이 수업만 바뀌고 학기 수강신청 권한은 그대로입니다. 이미 듣는 수업과 시간이 겹치면 그 학생은 넣지 않습니다.",
  "say.summary.courseLimit": "「{{course}}」의 수강정원을 {{before}} → {{after}}(으)로 바꿉니다(지금 수강생 {{n}}명). 이 카드는 수강정원만 바꿉니다.",
  "say.summary.courseClassroom": "「{{course}}」의 강의실을 {{before}} → {{after}}(으)로 바꿉니다.",
  "say.summary.courseRename": "「{{course}}」 수업 이름을 「{{title}}」(으)로 바꿉니다(수강생 {{n}}명의 수강 신청에도 새 이름이 들어감).",
  "say.summary.courseSubject": "「{{course}}」의 교과목을 {{before}} → {{after}}(으)로 바꿉니다. 수업 이름은 그대로입니다.",
  "say.summary.courseDelete": "「{{course}}」 수업을 지웁니다(수강생 0명). 지운 수업은 되돌릴 수 없습니다.",
  "say.summary.courseTime": "「{{course}}」의 수업 시간을 {{before}} → {{after}}(으)로 바꿉니다(수강생 0명). 이 카드는 수업 시간만 바꿉니다.",
  "say.note.samePeers": "같은 시간에 강의계획서 고르는 칸 값이 같은 수업이 있어 학생 시간이 겹칠 수 있습니다: {{list}}.",
  "say.value.peopleChange": "{{n}}명 → {{to}}명",
  "say.value.peopleOne": "{{n}}명",
  "say.value.peopleMany": "{{n}}명",
  // 확인 카드 요약: 보드 관리(사람 넣고 빼기·복제·만들기)
  "say.summary.boardAddMembers": "「{{board}}」 보드에 {{n}}명을 구성원으로 넣습니다: {{names}}.",
  "say.summary.boardRemoveMembers": "「{{board}}」 보드에서 {{n}}명을 뺍니다: {{names}}.",
  "say.summary.boardAddWriters": "「{{board}}」 보드에서 {{n}}명에게 글쓴이 권한(활동 만들기·관리)을 줍니다: {{names}}.",
  "say.summary.boardRemoveWriters": "「{{board}}」 보드에서 {{n}}명의 글쓴이 권한을 거둡니다: {{names}}.",
  "say.part.fromCourse": "「{{course}}」 수강생입니다.",
  "say.part.fromGroup": "{{group}} 학생입니다.",
  "say.note.boardInviteNotifies": "넣은 사람에게 보드 초대 알림이 갑니다.",
  "say.note.boardInviteOff": "이 보드는 초대 알림이 꺼져 있어 알림은 가지 않습니다.",
  "say.note.boardRemoveKeeps": "글쓴이 권한도 함께 빠지고, 이미 낸 응답은 남습니다.",
  "say.note.boardWriterStays": "구성원이면 응답자로 남습니다.",
  "say.note.alreadyInSkipped": "{{names}}은(는) 이미 있어 건너뜁니다.",
  "say.note.first80": "사람이 많아 앞 80명만 담았습니다.",
  "say.summary.boardDuplicate": "「{{board}}」 보드를 「{{name}}」(으)로 복제합니다.",
  "say.part.brought.forms": "활동 {{n}}개를 비공개로 옮겨 담습니다.",
  "say.part.brought.posts": "글 {{n}}개를 비공개로 옮겨 담습니다.",
  "say.part.left.forms": "활동 {{n}}개는 옮기지 않습니다.",
  "say.part.left.posts": "글 {{n}}개는 옮기지 않습니다.",
  "say.note.duplicateKeepsOut": "응답·댓글은 옮기지 않습니다. 나만 관리자입니다.",
  "say.note.duplicateGroups": "구성원은 원본처럼 {{groups}} 전체이고, 따로 넣은 사람 명단은 옮기지 않습니다.",
  "say.note.duplicateOnlyMe": "따로 넣은 구성원 명단은 옮기지 않아 아직 나만 있습니다.",
  "say.summary.boardCreate": "「{{name}}」을(를) 새 보드로 만듭니다({{scope}}, 보기 {{view}}).",
  "say.note.boardStartsPrivate": "구성원이 없어 나와 학교 관리자만 볼 수 있습니다(비공개).",
  // 확인 카드 요약: 활동 만들기·활동 고정
  "say.note.courseBoardCreated": "「{{board}}」 수업 보드가 아직 없어 먼저 만듭니다(수업 담당 교사는 관리자, 수강생 {{n}}명은 응답자).",
  "say.summary.activityCreateDraft": "「{{board}}」 보드에 {{kind}} 「{{title}}」을(를) 비공개로 만듭니다.",
  "say.summary.activityCreatePublic": "「{{board}}」 보드에 {{kind}} 「{{title}}」을(를) 만들고 바로 공개합니다.",
  "say.note.draftOnlyMe": "공개 전에는 나만 봅니다.",
  "say.note.publishVisible": "공개하면 보드 구성원에게 보이고 응답을 받습니다(보드 알림 설정에 따라 알림).",
  "say.summary.activityPin": "「{{title}}」({{board}}) 활동을 내 활동 목록 맨 위에 고정합니다(나에게만 보이는 순서).",
  "say.summary.activityUnpin": "「{{title}}」({{board}}) 활동을 내 활동 목록 고정에서 풉니다(나에게만 보이는 순서).",
};
