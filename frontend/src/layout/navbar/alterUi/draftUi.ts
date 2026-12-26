import i18n from "i18n";
import { TAlterSkillId } from "contexts/alterContext";
import { formResponseModePart, FormResponseModeField } from "./formResponseMode";
import {
  isActivityDraft,
  isArchiveDraft,
  isAssessmentGradeDraft,
  isDeckDraft,
  isSheetDraft,
  isSiteDraft,
  isDocumentDraft,
  isEvalDraft,
  isFormDraft,
  isFormResponseDraft,
  isSearchDraft,
  isSyllabusDraft,
  TAlterDraftResult,
  TAlterDocumentReviewResult,
} from "./types";

export type ApplyPolicy = "once" | "reapply";

/** 스킬 칩·말풍선 태그에 쓰는 짧은 이름 */
export const SKILL_LABEL: Record<TAlterSkillId, string> = {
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
  "assessment-grade": "채점",
  search: "검색",
  agent: "에이전트",
  "class-review": "수업 점검",
  "student-support": "학생 지원",
  "admin-brief": "행정 정리",
};

/** 설정(prep)을 거쳐 초안·점검·채점 결과를 만드는 스킬 (검색 제외) */
export const isDraftPrepSkill = (skill: TAlterSkillId) =>
  skill === "syllabus-draft" ||
  skill === "evaluation-draft" ||
  skill === "archive-draft" ||
  skill === "document-draft" ||
  skill === "document-review" ||
  skill === "form-response-draft" ||
  skill === "activity-draft" ||
  skill === "form-draft" ||
  skill === "deck-draft" ||
  skill === "sheet-draft" ||
  skill === "site-draft" ||
  skill === "assessment-grade";

export type DraftMetaVariant =
  | "neutral"
  | "good"
  | "fair"
  | "needs"
  | "empty";

export const DOCUMENT_DOC_TYPES: Array<{ id: string; label: string }> = [
  { id: "manual", label: "매뉴얼·안내" },
  { id: "notice", label: "공지" },
  { id: "minutes", label: "회의록" },
  { id: "checklist", label: "체크리스트" },
  { id: "table", label: "표 중심 안내" },
  { id: "lesson", label: "학습 자료" },
  { id: "general", label: "일반 문서" },
];

export const ACTIVITY_FORM_TYPES: Array<{ id: string; label: string }> = [
  { id: "survey", label: "설문·조사" },
  { id: "quiz", label: "퀴즈" },
  { id: "application", label: "신청·접수" },
  { id: "checklist", label: "체크리스트" },
  { id: "interactive", label: "인터랙티브(학습 도구)" },
  { id: "assessment", label: "평가 활동" },
  { id: "general", label: "일반 활동" },
];

export const reviewLevelToVariant = (level?: string): DraftMetaVariant => {
  if (level === "good") return "good";
  if (level === "fair") return "fair";
  if (level === "empty") return "empty";
  return "needs";
};

/** once: 수업·평가·기록 / reapply: 문서·응답·활동·발표·채점 */
export const applyPolicyForDraft = (
  draft: TAlterDraftResult
): ApplyPolicy | null => {
  if (isSyllabusDraft(draft) || isEvalDraft(draft) || isArchiveDraft(draft)) {
    return "once";
  }
  if (
    isDocumentDraft(draft) ||
    isFormResponseDraft(draft) ||
    isActivityDraft(draft) ||
    isFormDraft(draft) ||
    isDeckDraft(draft) ||
    isSheetDraft(draft) ||
    isSiteDraft(draft) ||
    isAssessmentGradeDraft(draft)
  ) {
    return "reapply";
  }
  return null;
};

export const applyLabelForDraft = (
  draft: TAlterDraftResult,
  applied: boolean
): string => {
  const policy = applyPolicyForDraft(draft);
  if (!policy) return i18n.t("alter:apply.put");
  if (policy === "once") {
    if (applied) return i18n.t("alter:answer.inserted");
    if (isSyllabusDraft(draft)) return i18n.t("alter:apply.syllabus");
    return i18n.t("alter:apply.preview");
  }
  if (applied) return i18n.t("alter:apply.again");
  if (isDocumentDraft(draft)) return i18n.t("alter:apply.document");
  if (isFormResponseDraft(draft)) return i18n.t("alter:apply.form");
  if (isActivityDraft(draft)) return i18n.t("alter:apply.activity");
  if (isFormDraft(draft)) return i18n.t("alter:apply.editor");
  if (isDeckDraft(draft)) return i18n.t("alter:apply.deck");
  if (isSheetDraft(draft)) return i18n.t("alter:apply.sheet");
  if (isSiteDraft(draft)) return i18n.t("alter:apply.site");
  if (isAssessmentGradeDraft(draft)) return i18n.t("alter:apply.grading");
  return i18n.t("alter:apply.put");
};

export const isApplyDisabled = (
  draft: TAlterDraftResult,
  applied: boolean
): boolean => {
  const policy = applyPolicyForDraft(draft);
  return policy === "once" && applied;
};

export type PrepKind =
  | "syllabus"
  | "evaluation"
  | "archive"
  | "document"
  | "document-review"
  | "form-response"
  | "activity"
  | "form"
  | "deck"
  | "sheet"
  | "site"
  | "assessment-grade"
  | "search"
  | null;

export const prepKindFromSkill = (
  showPrep: boolean,
  skill: TAlterSkillId
): PrepKind => {
  if (!showPrep) return null;
  switch (skill) {
    case "syllabus-draft":
      return "syllabus";
    case "evaluation-draft":
      return "evaluation";
    case "archive-draft":
      return "archive";
    case "document-draft":
      return "document";
    case "document-review":
      return "document-review";
    case "form-response-draft":
      return "form-response";
    case "activity-draft":
      return "activity";
    case "form-draft":
      return "form";
    case "deck-draft":
      return "deck";
    case "sheet-draft":
      return "sheet";
    case "site-draft":
      return "site";
    case "assessment-grade":
      return "assessment-grade";
    case "search":
      return "search";
    default:
      return null;
  }
};

type MessageLike = {
  draft?: TAlterDraftResult | null;
  review?: TAlterDocumentReviewResult | null;
};

const messageMatchesPrep = (
  m: MessageLike,
  prepKind: PrepKind
): boolean => {
  if (!prepKind) return false;
  if (prepKind === "document-review") return !!m.review;
  if (!m.draft) return false;
  switch (prepKind) {
    case "syllabus":
      return isSyllabusDraft(m.draft);
    case "evaluation":
      return isEvalDraft(m.draft);
    case "archive":
      return isArchiveDraft(m.draft);
    case "document":
      return isDocumentDraft(m.draft);
    case "form-response":
      return isFormResponseDraft(m.draft);
    case "activity":
      return isActivityDraft(m.draft);
    case "form":
      return isFormDraft(m.draft);
    case "deck":
      return isDeckDraft(m.draft);
    case "sheet":
      return isSheetDraft(m.draft);
    case "site":
      return isSiteDraft(m.draft);
    case "assessment-grade":
      return isAssessmentGradeDraft(m.draft);
    case "search":
      return isSearchDraft(m.draft);
    default:
      return false;
  }
};

/** 대화에 이 prep 종류의 결과(초안·점검)가 이미 있는지 */
export const hasPrepResult = (
  prepKind: PrepKind,
  messages: MessageLike[]
): boolean => messages.some((m) => messageMatchesPrep(m, prepKind));

export const prepPrimaryLabel = (
  prepKind: PrepKind,
  messages: MessageLike[]
): string => {
  if (!prepKind) return i18n.t("alter:ui.send");
  const hasResult = hasPrepResult(prepKind, messages);
  if (prepKind === "document-review") {
    return hasResult ? i18n.t("alter:prep.recheck") : i18n.t("alter:skill.document-review");
  }
  if (prepKind === "assessment-grade") {
    return hasResult ? i18n.t("alter:prep.rewrite") : i18n.t("alter:prep.gradeDraft");
  }
  if (prepKind === "search") {
    return hasResult ? i18n.t("alter:prep.searchAgain") : i18n.t("alter:skill.search");
  }
  return hasResult ? i18n.t("alter:prep.rewrite") : i18n.t("alter:prep.writeDraft");
};

export const docTypeLabel = (docType?: string) =>
  DOCUMENT_DOC_TYPES.find((t) => t.id === docType)?.label || docType || "";

export const activityFormTypeLabel = (formType?: string) =>
  ACTIVITY_FORM_TYPES.find((t) => t.id === formType)?.label || formType || "";

export const adminFormTypeLabel = (formType?: string) =>
  formType === "syllabus"
    ? "강의계획서"
    : formType === "print"
      ? "출력"
      : formType === "timetable"
        ? "시간표"
        : // "other"나 예전 양식 종류는 영문 id 대신 한국어로 (서버 허용 값과 같게)
          formType
          ? "기타 양식"
          : "";

/**
 * Alter.module.scss skillTone* — 스킬마다 고유 색 (일부는 보드 필터 톤과 같음)
 * @see frontend/src/layout/navbar/Alter.module.scss
 */
export type SkillToneKey =
  | "skillToneChat"
  | "skillToneSyllabus"
  | "skillToneEvaluation"
  | "skillToneArchive"
  | "skillToneDocument"
  | "skillToneDocumentReview"
  | "skillToneFormResponse"
  | "skillToneActivity"
  | "skillToneForm"
  | "skillToneDeck"
  | "skillToneSheet"
  | "skillToneSite"
  | "skillToneAssessmentGrade"
  | "skillToneSearch"
  | "skillToneAgent";

export const SKILL_TONE_KEY: Record<TAlterSkillId, SkillToneKey> = {
  chat: "skillToneChat", // Optional · 일반
  "syllabus-draft": "skillToneSyllabus", // Pending · 수업
  "evaluation-draft": "skillToneEvaluation", // Approval · 할 일
  "archive-draft": "skillToneArchive", // Draft
  "document-draft": "skillToneDocument", // Scheduled
  "document-review": "skillToneDocumentReview", // Closed
  "form-response-draft": "skillToneFormResponse", // 초록 · Submitted
  "activity-draft": "skillToneActivity", // 로즈
  "form-draft": "skillToneForm", // 하늘
  "deck-draft": "skillToneDeck", // 보라
  "sheet-draft": "skillToneSheet", // 초록
  "site-draft": "skillToneSite", // 청록
  "assessment-grade": "skillToneAssessmentGrade", // 딥오렌지
  search: "skillToneSearch", // 인디고
  agent: "skillToneAgent", // 틸
  "class-review": "skillToneAgent",
  "student-support": "skillToneAgent",
  "admin-brief": "skillToneAgent",
};

/**
 * 패널 위 모드 표시. 예전 "질문"은 읽기 전용으로 읽혔는데, 그 모드의 Alter도 일정 추가처럼 바꾸는 일을
 * 확인 카드로 준비한다(#716). 무엇이든 맡길 수 있고 바꾸는 일은 카드를 눌러야 저장된다는 뜻으로 "대화"라 부른다.
 */
export const alterModeLabel = (inPrep: boolean): string =>
  inPrep ? i18n.t("alter:mode.prep") : i18n.t("alter:mode.chat");

/** 모드 표시에 마우스를 올리면 보이는 설명 */
export const alterModeTitle = (inPrep: boolean) =>
  inPrep
    ? i18n.t("alter:mode.prepTitle")
    : i18n.t("alter:mode.chatTitle");

/** 접힌 prep dock에 보여줄 짧은 요약 조각 */
export const buildPrepSummaryParts = (input: {
  prepKind: PrepKind;
  evalTargetCount?: number;
  evalStudentCount?: number;
  evalFillEmptyOnly?: boolean;
  archiveTargetCount?: number;
  archiveStudentCount?: number;
  archiveFillEmptyOnly?: boolean;
  archiveWriteMode?: "perStudent" | "sameText";
  docWriteMode?: "create" | "refine";
  docTypeLabel?: string;
  formResponseFieldCount?: number;
  formResponseFillEmptyOnly?: boolean;
  formResponseWriteMode?: "create" | "refine"; formResponseFields?: FormResponseModeField[];
  formResponsePastCount?: number;
  activityFormTypeLabel?: string;
  activityWriteMode?: "create" | "refine";
  formWriteMode?: "create" | "refine";
  formTypeLabel?: string;
  /** 발표·시트처럼 설정이 스스로 만든 조각 */
  ownParts?: string[];
  gradeFillEmptyOnly?: boolean;
  gradeStudentCount?: number;
  gradeLabel?: string;
  guidelineCount?: number;
  searchSeasonScope?: "current" | "activated" | "season" | "school";
}): string[] => {
  const parts: string[] = [];
  const { prepKind } = input;
  if (!prepKind) return parts;

  if (prepKind === "evaluation") {
    if (input.evalTargetCount != null) parts.push(`항목 ${input.evalTargetCount}`);
    if (input.evalStudentCount != null) parts.push(`학생 ${input.evalStudentCount}`);
    parts.push(input.evalFillEmptyOnly ? "빈 칸만" : "종합 재작성");
  } else if (prepKind === "archive") {
    if (input.archiveTargetCount != null) parts.push(`항목 ${input.archiveTargetCount}`);
    if (input.archiveStudentCount != null) parts.push(`학생 ${input.archiveStudentCount}`);
    if (input.archiveWriteMode === "sameText") parts.push("동일 문구");
    parts.push(input.archiveFillEmptyOnly ? "빈 칸만" : "덮어쓰기 가능");
  } else if (prepKind === "document") {
    parts.push(input.docWriteMode === "refine" ? "다듬기" : "새 작성");
    if (input.docTypeLabel) parts.push(input.docTypeLabel);
    parts.push(...(input.ownParts || []));
  } else if (prepKind === "document-review") {
    if (input.guidelineCount != null) {
      parts.push(`지침 ${input.guidelineCount}`);
    }
  } else if (prepKind === "form-response") {
    if (input.formResponseWriteMode) parts.push(formResponseModePart(input.formResponseWriteMode, input.formResponseFields)); // 접혀도 보이게(#2481)
    if (input.formResponseFieldCount != null) parts.push(`필드 ${input.formResponseFieldCount}`);
    if (input.formResponseFillEmptyOnly) parts.push("빈 칸만");
    if (input.formResponsePastCount) parts.push(`지난 응답 ${input.formResponsePastCount}건`);
  } else if (prepKind === "activity") {
    parts.push(input.activityWriteMode === "refine" ? "다듬기" : "새 작성");
    if (input.activityFormTypeLabel) parts.push(input.activityFormTypeLabel);
  } else if (prepKind === "form") {
    parts.push(input.formWriteMode === "refine" ? "다듬기" : "새 작성");
    if (input.formTypeLabel) parts.push(input.formTypeLabel);
  } else if (prepKind === "deck" || prepKind === "sheet" || prepKind === "site") {
    parts.push(...(input.ownParts || []));
  } else if (prepKind === "assessment-grade") {
    if (input.gradeStudentCount != null) {
      parts.push(`학생 ${input.gradeStudentCount}`);
    } else if (input.gradeLabel) {
      parts.push(input.gradeLabel);
    }
    parts.push(input.gradeFillEmptyOnly ? "빈 칸만" : "덮어쓰기");
  } else if (prepKind === "syllabus") {
    if (input.guidelineCount != null) {
      parts.push(`지침 ${input.guidelineCount}`);
    }
  } else if (prepKind === "search") {
    parts.push(
      input.searchSeasonScope === "activated" ? "활성 학기 전부" : "현재 학기"
    );
  }
  return parts;
};

/** dense prep(평가·기록)은 기본 접기 */
export const shouldDefaultCollapsePrep = (skill: TAlterSkillId): boolean =>
  skill === "evaluation-draft" ||
  skill === "archive-draft" ||
  skill === "assessment-grade";

export const canActivateRefinePrompt = ({
  usageLimitExceeded = false,
  isWorking = false,
  isRefining = false,
  attachUploading = false,
}: {
  usageLimitExceeded?: boolean;
  isWorking?: boolean;
  isRefining?: boolean;
  attachUploading?: boolean;
} = {}) =>
  !usageLimitExceeded && !isWorking && !isRefining && !attachUploading;

export const fullscreenToggleLabel = (isFullscreen: boolean) =>
  isFullscreen ? i18n.t("alter:toggle.restore") : i18n.t("alter:web.fullscreen");

export const searchCodeToggleLabel = (open: boolean) =>
  open ? i18n.t("alter:toggle.hideCode") : i18n.t("alter:web.viewCode");

export const sourceToggleLabel = (open: boolean) =>
  open ? i18n.t("alter:toggle.hideSource") : i18n.t("alter:toggle.showSource");

export const searchPdfLabel = () => i18n.t("alter:toggle.getPdf");

export const searchHasCode = (draft?: {
  sql?: string;
  vizCode?: string;
} | null) =>
  Boolean(String(draft?.sql || "").trim() || String(draft?.vizCode || "").trim());
