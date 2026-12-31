/**
 * 스킬 id 목록.
 * aiSkills.js에서 옮겨 온 초안 스킬 공용 커널(#874). 동작은 옮기기 전과 같다.
 */

export const SKILL_IDS = {
  CHAT: "chat",
  SYLLABUS_DRAFT: "syllabus-draft",
  /** @deprecated syllabus-draft 로 교체됨. resolveSkillId 에서 매핑 */
  SYLLABUS_REVIEW: "syllabus-draft",
  EVALUATION_DRAFT: "evaluation-draft",
  ARCHIVE_DRAFT: "archive-draft",
  DOCUMENT_DRAFT: "document-draft",
  DOCUMENT_REVIEW: "document-review",
  FORM_RESPONSE_DRAFT: "form-response-draft",
  ACTIVITY_DRAFT: "activity-draft",
  FORM_DRAFT: "form-draft",
  DECK_DRAFT: "deck-draft",
  SHEET_DRAFT: "sheet-draft",
  SITE_DRAFT: "site-draft",
  IMAGE_DRAFT: "image-draft",
  ASSESSMENT_GRADE: "assessment-grade",
  SEARCH: "search",
  AGENT: "agent",
};
