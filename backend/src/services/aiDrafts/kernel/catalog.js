/**
 * 스킬 목록과 id 정규화.
 * aiSkills.js에서 옮겨 온 초안 스킬 공용 커널(#874). 동작은 옮기기 전과 같다.
 */
import { SKILL_IDS } from "./ids.js";

/** @type {Record<string, { id: string, name: string, description: string, profile: string }>} */
export const SKILL_CATALOG = {
  [SKILL_IDS.CHAT]: {
    id: SKILL_IDS.CHAT,
    name: "챗봇",
    description: "학습·작성에 대한 범용 도우미 대화",
    profile: "chat",
  },
  [SKILL_IDS.SYLLABUS_DRAFT]: {
    id: SKILL_IDS.SYLLABUS_DRAFT,
    name: "수업",
    description: "제공된 정보·자료로 강의계획서 항목 초안을 작성합니다",
    profile: "syllabusDraft",
  },
  [SKILL_IDS.EVALUATION_DRAFT]: {
    id: SKILL_IDS.EVALUATION_DRAFT,
    name: "평가",
    description: "선택한 평가 항목의 초안을 작성합니다",
    profile: "evaluationDraft",
  },
  [SKILL_IDS.ARCHIVE_DRAFT]: {
    id: SKILL_IDS.ARCHIVE_DRAFT,
    name: "기록",
    description: "학생 기록 항목의 초안을 작성합니다",
    profile: "archiveDraft",
  },
  [SKILL_IDS.DOCUMENT_DRAFT]: {
    id: SKILL_IDS.DOCUMENT_DRAFT,
    name: "문서",
    description: "보드 문서 마크다운 초안을 작성·다듬습니다",
    profile: "documentDraft",
  },
  [SKILL_IDS.DOCUMENT_REVIEW]: {
    id: SKILL_IDS.DOCUMENT_REVIEW,
    name: "문서 점검",
    description: "문서를 작성 지침에 맞춰 점검하고 리포트를 제공합니다",
    profile: "documentReview",
  },
  [SKILL_IDS.FORM_RESPONSE_DRAFT]: {
    id: SKILL_IDS.FORM_RESPONSE_DRAFT,
    name: "응답",
    description:
      "양식 응답 필드 초안을 작성하고, 문서형 필드는 템플릿의 작성 칸만 채웁니다",
    profile: "formResponseDraft",
  },
  [SKILL_IDS.ACTIVITY_DRAFT]: {
    id: SKILL_IDS.ACTIVITY_DRAFT,
    name: "활동",
    description: "보드 활동(양식) 구조·안내 초안을 작성·다듬습니다",
    profile: "activityDraft",
  },
  [SKILL_IDS.FORM_DRAFT]: {
    id: SKILL_IDS.FORM_DRAFT,
    name: "양식",
    description:
      "시간표·강의계획서·출력 양식 문서를 규칙과 데이터 연결에 맞게 작성·수정합니다",
    profile: "formDraft",
  },
  [SKILL_IDS.DECK_DRAFT]: {
    id: SKILL_IDS.DECK_DRAFT,
    name: "발표",
    description: "요청과 자료로 발표 쪽을 만듭니다",
    profile: "deckDraft",
  },
  [SKILL_IDS.SHEET_DRAFT]: {
    id: SKILL_IDS.SHEET_DRAFT,
    name: "시트",
    description: "표를 만들고 수식, 합계, 정렬을 넣습니다",
    profile: "sheetDraft",
  },
  [SKILL_IDS.SITE_DRAFT]: {
    id: SKILL_IDS.SITE_DRAFT,
    name: "홈페이지",
    description: "스타일을 입힌 홈페이지를 만들고 고칩니다",
    profile: "siteDraft",
  },
  [SKILL_IDS.IMAGE_DRAFT]: {
    id: SKILL_IDS.IMAGE_DRAFT,
    name: "이미지",
    description: "그림체와 비율을 골라 그림 한 장을 그립니다",
    profile: "imageDraft",
  },
  [SKILL_IDS.ASSESSMENT_GRADE]: {
    id: SKILL_IDS.ASSESSMENT_GRADE,
    name: "채점",
    description:
      "평가 응답을 루브릭·채점 기준에 맞춰 수준·점수·코멘트 초안을 작성합니다",
    profile: "assessmentGrade",
  },
  [SKILL_IDS.SEARCH]: {
    id: SKILL_IDS.SEARCH,
    name: "검색",
    description:
      "권한 있는 학사 데이터를 SQL로 찾아 표·통계로 보여 줍니다",
    profile: "search",
  },
  [SKILL_IDS.AGENT]: {
    id: SKILL_IDS.AGENT,
    name: "에이전트",
    description:
      "할 일과 제품 안내를 도구로 직접 조회한 뒤 답합니다",
    profile: "agent",
  },
};

export const listSkills = () => Object.values(SKILL_CATALOG);

export const resolveSkillId = (raw) => {
  let id = String(raw || SKILL_IDS.CHAT).trim();
  if (id === "syllabus-review") id = SKILL_IDS.SYLLABUS_DRAFT;
  return SKILL_CATALOG[id] ? id : SKILL_IDS.CHAT;
};
