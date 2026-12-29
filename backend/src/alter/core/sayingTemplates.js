/**
 * 화면 글 틀(sayings.js) 가운데 저장된 템플릿을 쓰는 도구(use_template)의 카드·결과 글(#2778). 읽기 줄(read.template*)은 sayingReads.js에 있다.
 * 조사가 갈리는 문장은 sayAs로 종류만 붙인다 — 여기의 글은 대표 문장이다. No domain imports.
 */
export const TEMPLATE_SAYINGS = {
  "say.link.templateForms": { ko: "관리자 양식 열기", en: "Open admin forms" },
  "say.link.templateBoards": { ko: "보드 목록 열기", en: "Open boards" },
  // 확인 카드
  "say.summary.templatePost": { ko: "「{{board}}」 보드에 템플릿 「{{template}}」(으)로 새 문서 「{{title}}」을(를) 비공개 초안으로 만듭니다.", en: "Create the private draft document “{{title}}” on the “{{board}}” board from the template “{{template}}”." },
  "say.summary.templateActivity": { ko: "「{{board}}」 보드에 템플릿 「{{template}}」(으)로 새 활동 「{{title}}」을(를) 비공개로 만듭니다.", en: "Create the private activity “{{title}}” on the “{{board}}” board from the template “{{template}}”." },
  "say.note.templateDraft": { ko: "공개하기 전에는 나만 보고 알림도 가지 않습니다.", en: "Until you publish it, only you see it and no notification is sent." },
  "say.note.templateSkeleton": { ko: "템플릿의 글과 표는 그대로 두고 칸만 채웁니다.", en: "The template's text and tables stay as they are; only the blanks are filled." },
  "say.note.templateNoSlots": { ko: "이 템플릿에서 채울 칸을 찾지 못해 내용 그대로 만듭니다.", en: "No blanks were found in this template, so it is copied as is." },
  "say.note.templateMoreSlots": { ko: "빈 자리가 많아 앞쪽 칸만 채울 수 있습니다. 나머지는 만든 뒤 문서에서 채워 주세요.", en: "There are many blanks, so only the first ones can be filled here. Fill in the rest in the document afterwards." },
  "say.note.templateNumbers": { ko: "대화에 없던 숫자가 들어 있습니다: {{numbers}}. 맞는지 확인해 주세요.", en: "These numbers were not in the conversation: {{numbers}}. Please check them." },
  "say.note.templatePeopleMissing": { ko: "템플릿에 있던 결재자·대상 중 {{n}}명은 지금 없는 계정이라 비워 둡니다.", en: "People in the template (such as approvers) whose accounts no longer exist are left blank: {{n}}." },
  "say.note.templateNoPeriod": { ko: "시작·마감이 없어 요일별 받기 설정은 꺼집니다.", en: "With no start and due date, the per-weekday setting is turned off." },
  "say.word.filledSlots": { ko: "채운 칸", en: "Filled blanks" },
  // 저장 뒤 한 줄
  "say.done.templatePost": { ko: "「{{board}}」 보드에 문서 「{{title}}」을(를) 비공개 초안으로 만들었습니다.", en: "Created the private draft document “{{title}}” on the board “{{board}}”." },
  "say.done.templateBlanks": { ko: "빈칸 {{n}}개는 문서에서 채워 주세요.", en: "Blanks left to fill in the document: {{n}}." },
  "say.done.templateActivity": { ko: "「{{board}}」 보드에 활동 「{{title}}」을(를) 비공개로 만들었습니다.", en: "Created the private activity “{{title}}” on the board “{{board}}”." },
};
