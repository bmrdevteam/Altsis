import type { TSiteDraft } from "components/samples/siteDraft";
import type { TDocContent } from "components/samples/types";
import type { TDeckDraft, TDraftPage } from "components/deck/deckBundle";
import type { TLookId } from "components/samples/looks";
import type { TSheetOp } from "components/sheetBook/sheetDraft";
import type { TFormDraftOp } from "utils/formDraftApply";

export type TSearchSeasonScope = "current" | "activated";

export type TAlterEvalDraftResult = {
  kind?: "evaluation";
  /** 평가 화면 밖에서 만든 초안이면 그 수업. 「평가 표에 넣기」가 그 수업 평가 화면으로 가져간다. */
  syllabusId?: string;
  classTitle?: string;
  targetLabels: string[];
  fillEmptyOnly: boolean;
  csv: string;
  rows: Array<{
    studentId: string;
    studentName?: string;
    studentGrade?: string;
    values: Record<string, string>;
  }>;
};

export type TAlterArchiveDraftResult = {
  kind: "archive";
  writeMode?: "perStudent" | "sameText";
  targetLabels: string[];
  fillEmptyOnly: boolean;
  rows: Array<{
    studentId: string;
    studentName?: string;
    studentGrade?: string;
    values: Record<string, string>;
  }>;
};

export type TAlterDocumentDraftResult = {
  kind: "document";
  writeMode?: "create" | "refine";
  docType?: string;
  title: string;
  content: string;
  /** 스타일을 입혔으면 그 이름과 내용. content는 같은 내용의 꾸밈 없는 글이다(styledDocument.ts) */
  look?: TLookId;
  doc?: TDocContent;
  /** 열려 있던 문서나 템플릿의 디자인을 입힌 글(서버 services/docDesign). content는 같은 내용의 꾸밈 없는 글이다 */
  dressed?: string;
  /** 걸려서 뺀 칸 */
  skipped?: string[];
  /** 자료에 없는 수 */
  numbers?: string[];
  /** 고친 웹 문서의 판(2부터). 서버 write_document가 앞 웹 문서를 고칠 때 붙인다. */
  version?: number;
  /** 고친 문서의 앞 이름. 고치며 이름이 바뀌었을 때만 서버 write_document가 붙인다(값이 바뀐 제목). */
  revises?: string;
  /** 같은 턴에 먼저 만든 문서들(서버 core/draftBundle.js). */
  earlier?: TAlterDocumentDraftResult[];
};

export type TAlterReviewLevel = "good" | "fair" | "needs_work" | "empty";

export type TAlterDocumentReviewResult = {
  summary: string;
  overallLevel: TAlterReviewLevel | string;
  items: Array<{
    field: string;
    level: TAlterReviewLevel | string;
    comment: string;
    suggestion: string;
    quote?: string;
    exampleBefore?: string;
    exampleAfter?: string;
  }>;
};

export type TAlterFormResponseDraftResult = {
  kind: "form-response";
  writeMode?: "create" | "refine";
  fillEmptyOnly?: boolean;
  byField: Record<string, unknown>;
};

export type TAlterActivityDraftResult = {
  kind: "activity";
  writeMode?: "create" | "refine";
  formType?: string;
  title: string;
  description?: string;
  fields: Array<{
    label?: string;
    type?: string;
    required?: boolean;
    permission?: string;
    options?: string[];
    content?: string;
    links?: Array<{ url?: string; title?: string }>;
    gradingMethod?: string;
    rubricIds?: string[];
    rubricKeys?: string[];
  }>;
  settings?: Record<string, unknown>;
  access?: {
    members?: "board" | { groups?: Record<string, boolean> };
    writers?: "board" | { groups?: Record<string, boolean> };
  };
  rubrics?: Array<{
    id?: string;
    key?: string;
    title?: string;
    levels?: Array<{ label?: string; points?: number }>;
  }>;
};

export type TAlterFormDraftResult = {
  kind: "form";
  writeMode?: "create" | "refine";
  formType?: string;
  title: string;
  blocks?: Array<{
    id?: string;
    type?: string;
    data?: Record<string, unknown>;
  }>;
  ops?: TFormDraftOp[];
};

export type TAlterAssessmentGradeDraftResult = {
  kind: "assessment-grade";
  fillEmptyOnly?: boolean;
  byField?: Record<
    string,
    {
      score?: number;
      levelId?: string;
      comment?: string;
      byRubric?: Record<string, { levelId?: string; comment?: string }>;
    }
  >;
  final?: { comment?: string };
  rows?: Array<{
    rowId: string;
    respondentName?: string;
    respondentId?: string;
    byField?: TAlterAssessmentGradeDraftResult["byField"];
    final?: { comment?: string };
  }>;
};

export type TAlterSyllabusDraftResult = {
  kind: "syllabus";
  summary?: string;
  items: Array<{ field: string; value: string }>;
  /** 수업 개설 칸 값(수업명·교과·수강정원). 강의계획서 칸이 아니라 화면 입력에 들어간다(#907). */
  basics?: Record<string, string>;
  /** 새 수업의 시간(시간표 양식의 칸 그대로) */
  courseTime?: { label: string; day: string; start: string; end: string }[];
  baseCourse?: string;
};

export type TAlterSearchColumn = { key: string; label: string };

export type TAlterSearchDraftResult = {
  kind: "search";
  sql?: string;
  columns: TAlterSearchColumn[];
  rows: Array<Record<string, string | number | boolean | null>>;
  rowCount?: number;
  truncated?: boolean;
  vizCode?: string;
};

/** 발표 초안(서버 aiDrafts/skills/deck). 넣기 전에는 쪽의 글만 보인다. */
export type TAlterDeckDraftResult = {
  kind: "deck";
  mode: "layout" | "free";
  title: string;
  look: TDeckDraft["look"];
  /** 입힐 견본 스타일. 열린 발표에서는 새 쪽의 스타일이거나 갈아입힐 스타일 */
  dress?: TLookId;
  /** 이미 입은 스타일을 dress로 바꾸는가 */
  restyle?: boolean;
  pages: TDraftPage[];
  /** 있는 쪽을 고치는 초안이면 할 일 */
  edits?: TDeckDraft["edits"];
  /** 걸려서 뺀 일과 까닭 */
  skipped?: string[];
  /** 쓰기 전에 확인할 것 */
  checks?: string[];
  /** 자료에 없는 수가 든 쪽 */
  numbers?: { title?: string; /** 고친 쪽(1부터) */ page?: number; numbers: string[] }[];
  pictures?: { id: string; by: string; page: string | null }[];
};

/** 시트 초안(서버 aiDrafts/skills/sheet). 시트에 할 일을 차례대로 적은 것이고 셈은 시트가 한다. */
export type TAlterSheetDraftResult = {
  kind: "sheet";
  place: "here" | "new";
  /** 빈 시트나 새 시트에 만든 것. 다른 글로 옮겨 넣을 수 있다. */
  fresh?: boolean;
  title: string;
  /** 입힐 견본 스타일 */
  dress?: TLookId;
  /** 이미 입은 스타일을 dress로 바꾸는가 */
  restyle?: boolean;
  ops: TSheetOp[];
  /** 쓰기 전에 확인할 것 */
  checks?: string[];
  /** 걸려서 뺀 일과 까닭 */
  skipped?: string[];
  /** 자료에 없는 수가 든 칸 */
  numbers?: { at: string; numbers: (string | number)[] }[];
};

/** 홈페이지 초안(서버 aiDrafts/skills/site). 구역의 글과 스타일 이름이고 그리는 것은 화면이 한다. */
export type TAlterSiteDraftResult = TSiteDraft & {
  kind: "site";
  /** 쓰기 전에 확인할 것 */
  checks?: string[];
  /** 걸려서 뺀 것과 까닭 */
  skipped?: string[];
  /** 자료에 없는 수 */
  numbers?: string[];
  /** 찾아 넣은 그림과 출처 */
  pictures?: { id: string; by: string; page: string | null }[];
};

export type TAlterDraftResult =
  | TAlterEvalDraftResult
  | TAlterArchiveDraftResult
  | TAlterDocumentDraftResult
  | TAlterFormResponseDraftResult
  | TAlterActivityDraftResult
  | TAlterFormDraftResult
  | TAlterDeckDraftResult
  | TAlterSheetDraftResult
  | TAlterSiteDraftResult
  | TAlterAssessmentGradeDraftResult
  | TAlterSyllabusDraftResult
  | TAlterSearchDraftResult;

export type TGuidelineItem = {
  _id: string;
  title: string;
  content?: string;
};

export const isSyllabusDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterSyllabusDraftResult => {
  if (!draft) return false;
  if (draft.kind === "syllabus") return true;
  const anyDraft = draft as unknown as {
    items?: unknown;
    rows?: unknown;
  };
  return Array.isArray(anyDraft.items) && !Array.isArray(anyDraft.rows);
};

export const isArchiveDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterArchiveDraftResult => {
  if (!draft) return false;
  return (draft as { kind?: string }).kind === "archive";
};

export const isDocumentDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterDocumentDraftResult => {
  if (!draft) return false;
  return (draft as { kind?: string }).kind === "document";
};

export const isFormResponseDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterFormResponseDraftResult => {
  if (!draft) return false;
  return (draft as { kind?: string }).kind === "form-response";
};

export const isActivityDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterActivityDraftResult => {
  if (!draft) return false;
  return (draft as { kind?: string }).kind === "activity";
};

export const isFormDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterFormDraftResult => {
  if (!draft) return false;
  return (draft as { kind?: string }).kind === "form";
};

export const isDeckDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterDeckDraftResult => (draft as { kind?: string } | null | undefined)?.kind === "deck";

export const isSheetDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterSheetDraftResult => (draft as { kind?: string } | null | undefined)?.kind === "sheet";

export const isSiteDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterSiteDraftResult => (draft as { kind?: string } | null | undefined)?.kind === "site";

export const isAssessmentGradeDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterAssessmentGradeDraftResult => {
  if (!draft) return false;
  return (draft as { kind?: string }).kind === "assessment-grade";
};

export const isSearchDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterSearchDraftResult => {
  if (!draft) return false;
  return (draft as { kind?: string }).kind === "search";
};

export const isEvalDraft = (
  draft?: TAlterDraftResult | null
): draft is TAlterEvalDraftResult => {
  if (
    !draft ||
    isArchiveDraft(draft) ||
    isDocumentDraft(draft) ||
    isFormResponseDraft(draft) ||
    isActivityDraft(draft) ||
    isFormDraft(draft) ||
    isDeckDraft(draft) ||
    isSheetDraft(draft) ||
    isSiteDraft(draft) ||
    isAssessmentGradeDraft(draft) ||
    isSearchDraft(draft)
  )
    return false;
  const anyDraft = draft as unknown as { rows?: unknown; kind?: string };
  return Array.isArray(anyDraft.rows) && anyDraft.kind !== "archive";
};

/**
 * 지금 연 평가 화면이 이 평가 초안의 수업인지. 화면에서 만든 초안(syllabusId 없음)은 그 화면 것이다.
 */
export const isEvalDraftPage = (
  draft: TAlterEvalDraftResult,
  pageContext?: {
    pageType?: string;
    syllabusId?: string;
    applyEvaluationCsv?: unknown;
  } | null
) =>
  pageContext?.pageType === "evaluation" &&
  !!pageContext.applyEvaluationCsv &&
  (!draft.syllabusId ||
    String(pageContext.syllabusId || "") === String(draft.syllabusId));
