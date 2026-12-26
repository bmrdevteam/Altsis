/**
 * Alter 스킬 id → 사람이 부르는 이름. 학교 「AI」 탭의 스킬 탭(frontend AISettings SKILLS)과 같은 이름·순서이고,
 * 라이브러리 태그로만 쓰는 스킬(채점·에이전트)이 뒤에 붙는다(services/aiLibraryAcl.js LIBRARY_SKILL_IDS).
 */
export const SCHOOL_AI_SKILL_LABELS = {
  chat: "챗봇",
  "syllabus-draft": "수업",
  "evaluation-draft": "평가",
  "archive-draft": "기록",
  "document-draft": "문서",
  "document-review": "문서 점검",
  "form-response-draft": "응답",
  "activity-draft": "활동",
  "form-draft": "양식",
  "deck-draft": "발표",
  "sheet-draft": "시트",
  "site-draft": "홈페이지",
  search: "검색",
};

export const LIBRARY_SKILL_LABELS = { ...SCHOOL_AI_SKILL_LABELS, "assessment-grade": "채점", agent: "에이전트" };

/** 틀에 끼울 스킬 이름 값: 정해진 스킬이면 낱말 열쇠(다른 언어 화면이 그 언어 이름으로 그린다), 아니면 글자 그대로. */
export const skillWordOf = (skill, label) => (LIBRARY_SKILL_LABELS[skill] === label ? { labelSay: `say.word.skill.${String(skill).replace(/-/g, "_")}` } : { label });
