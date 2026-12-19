/**
 * Alter 대화 위 「현재 화면」 이름. 화면이 이름(label)을 주면 그것, 아니면 화면 종류로 정한 이름,
 * 등록 안 된 화면이면 보이는 글자로 읽은 이름(screenName), 그것도 없으면 「일반」.
 */
export const PAGE_TYPE_LABEL: Record<string, string> = {
  "syllabus-edit": "강의계획서 작성",
  syllabus: "강의계획서",
  evaluation: "평가",
  archive: "기록",
  docs: "문서함",
  document: "문서",
  "form-response": "응답",
  activity: "활동",
  "form-editor": "양식",
  "assessment-grade": "채점",
  "course-list": "수업 목록",
  course: "수업",
  calendar: "캘린더",
  sheet: "응답 기록",
  guide: "Altsis 안내",
};

export const screenLabel = (pageContext: { label?: string; pageType?: string } | null | undefined, screenName?: string): string =>
  pageContext?.label ||
  (pageContext?.pageType ? PAGE_TYPE_LABEL[pageContext.pageType] : undefined) ||
  (!pageContext && screenName ? screenName : "일반");
