import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from "react";
import {
  TAltFormField,
  TAltFormSettings,
  TFormRubric,
} from "types/altForm";
import { TFormEvaluation } from "types/seasons";
import type { TFormResponsePeople } from "utils/formResponsePeople";
import { TSchoolFormArchiveField } from "types/schools";
import type {
  TAlterChatSnapshot,
  TAlterChatSnapshotItem,
} from "utils/alterChatSnapshot";
import type { TActivityDraftAccess } from "utils/activityDraft";
import type { TFormDraftOp } from "utils/formDraftApply";
import type { TDeckDraft, TDraftPlaced } from "components/deck/deckBundle";

export type { TAlterChatSnapshot, TAlterChatSnapshotItem };

export type TAlterSkillId =
  | "chat"
  | "syllabus-draft"
  | "evaluation-draft"
  | "archive-draft"
  | "document-draft"
  | "document-review"
  | "form-response-draft"
  | "activity-draft"
  | "form-draft"
  | "deck-draft"
  | "assessment-grade"
  | "search"
  | "agent"
  | "class-review"
  | "student-support"
  | "admin-brief";

export type TAlterReviewDocument = {
  title: string;
  content: string;
  fieldNames?: string[];
  studentLabel?: string;
};

export type TAlterAssessmentGradeField = {
  fieldId: string;
  label: string;
  gradingMethod: string;
  points?: number;
  rubrics: Array<{
    id: string;
    title?: string;
    levels: Array<{
      id: string;
      label: string;
      description?: string;
      points?: number;
    }>;
  }>;
};

export type TAlterAssessmentGradeContext = {
  formId: string;
  rowId: string;
  formTitle: string;
  boardName?: string;
  respondentName?: string;
  respondentId?: string;
  finalized: boolean;
  fields: TAlterAssessmentGradeField[];
  responses: Record<string, string>;
  currentDraft: {
    byField: Record<
      string,
      {
        score?: number;
        levelId?: string;
        comment?: string;
        byRubric?: Record<string, { levelId?: string; comment?: string }>;
      }
    >;
    final: { comment?: string };
  };
};

export type TAlterAssessmentGradeDraft = {
  byField?: TAlterAssessmentGradeContext["currentDraft"]["byField"];
  final?: { comment?: string };
  fillEmptyOnly?: boolean;
  rows?: Array<{
    rowId: string;
    respondentName?: string;
    respondentId?: string;
    byField?: TAlterAssessmentGradeContext["currentDraft"]["byField"];
    final?: { comment?: string };
  }>;
};

export type TAlterAssessmentGradeRow = {
  rowId: string;
  respondentName?: string;
  respondentId?: string;
  finalized: boolean;
  empty: boolean;
  currentDraft: TAlterAssessmentGradeContext["currentDraft"];
};

export type TAlterActivitySnapshot = {
  title: string;
  description: string;
  fields: TAltFormField[];
  settings: TAltFormSettings & Record<string, unknown>;
  rubrics?: TFormRubric[];
  boardName?: string;
  access?: TActivityDraftAccess;
};

export type TAlterActivityDraft = {
  title?: string;
  description?: string;
  fields: TAltFormField[];
  settings?: Partial<TAltFormSettings> & Record<string, unknown>;
  rubrics?: TFormRubric[];
  access?: TActivityDraftAccess;
};

export type TAlterEvaluationRow = {
  studentId: string;
  studentName?: string;
  studentGrade?: string;
  evaluation: Record<string, unknown>;
};

export type TAlterArchiveRow = {
  studentId: string;
  studentName?: string;
  studentGrade?: string;
  archiveId?: string;
  registrationId?: string;
  values: Record<string, unknown>;
};

export type TAlterDocumentSnapshot = {
  title: string;
  content: string;
  boardName?: string;
};

export type TAlterFormResponseField = {
  fieldId: string;
  label?: string;
  type: string;
  permission?: string;
  options?: string[];
  template?: string;
  validation?: { min?: number; max?: number };
  currentValue?: unknown;
  /** 결재·회람 칸의 단계·후보(#868) */
  people?: TFormResponsePeople;
};

export type TAlterFormResponseSnapshot = {
  formId: string;
  formTitle: string;
  boardName?: string;
  fields: TAlterFormResponseField[];
  responses: Record<string, unknown>;
  userCandidates?: Array<{ user: string; userId: string; userName: string }>;
};

/** 양식 파일 칸 한 개 값(양식 첨부 올리기와 같은 모양) */
export type TFormFileItem = {
  originalName: string;
  key: string;
  mimeType?: string;
  size?: number;
};

export type TAlterFormResponseDraft = {
  byField?: Record<string, unknown>;
  fillEmptyOnly?: boolean;
  writeMode?: "create" | "refine";
  /** 파일 칸 id → 덧붙일 첨부(이미 있는 파일은 그대로 둔다) */
  files?: Record<string, TFormFileItem[]>;
};

export type TAlterFormDraft = {
  title?: string;
  writeMode?: "create" | "refine";
  formType?: string;
  blocks?: any[];
  ops?: TFormDraftOp[];
};

export type TAlterFormSnapshot = {
  formId: string;
  title: string;
  formType: "timetable" | "syllabus" | "print" | "other" | string;
  blocks: any[];
};

export type TAlterPageContext = {
  pageType:
    | "syllabus-edit"
    | "syllabus"
    | "evaluation"
    | "archive"
    | "document"
    | "docs"
    | "form-response"
    | "activity"
    | "form-editor"
    | "assessment-grade"
    | "deck"
    | "course-list"
    | "course"
    | "calendar"
    | "sheet"
    | "board-chat"
    | "board"
    | "guide"
    | "general";
  label?: string;
  subject?: string[];
  classTitle?: string;
  /** chat이 근거로 쓸 페이지 로드 데이터 (`dataExpand`: 데이터 확대) */
  getChatSnapshot?: (opts?: {
    dataExpand?: boolean;
  }) => TAlterChatSnapshot | null;
  getCurrentInfo?: () => Record<string, any>;
  formSyllabus?: any;
  applyFieldSuggestion?: (fieldLabel: string, suggestion: string) => void;
  applyInfoDraft?: (
    values: Record<string, string>
  ) => { applied: number; skipped: number };
  syllabusId?: string;
  formEvaluation?: TFormEvaluation;
  getEvaluationCsv?: () => string;
  getEvaluationRows?: () => TAlterEvaluationRow[];
  applyEvaluationCsv?: (
    csv: string,
    opts: { fillEmptyOnly: boolean }
  ) => { applied: number; skipped: number; unknownIds: string[]; changedIds?: string[] };
  /** 평가 표에서 고른 행(수강 _id)을 저장한다. 확인 카드 「반영」이 채운 행을 바로 저장할 때 쓴다(#729). */
  saveEvaluationRows?: (
    enrollmentIds: string[]
  ) => Promise<{ saved: number; failed: number }>;
  archiveLabel?: string;
  formArchiveFields?: TSchoolFormArchiveField[];
  getArchiveRows?: () => TAlterArchiveRow[];
  applyArchiveDraft?: (
    draft: {
      rows: Array<{
        studentId: string;
        values: Record<string, string>;
      }>;
      fillEmptyOnly?: boolean;
      targetLabels?: string[];
    },
    opts: { fillEmptyOnly: boolean }
  ) => { applied: number; skipped: number; unknownIds: string[] };
  boardId?: string;
  boardName?: string;
  /** 지금 연 활동(양식). 에이전트가 "이 활동"을 고를 때 쓴다. */
  formId?: string;
  /** 지금 연 보드 글. 에이전트가 "이 글"을 고를 때 쓴다. */
  postId?: string;
  getDocument?: () => TAlterDocumentSnapshot;
  applyDocumentDraft?: (draft: {
    title?: string;
    content: string;
  }) => { applied: boolean };
  /** 문서 점검용 스냅샷 (문서함·보드 문서) */
  getReviewDocument?: () => TAlterReviewDocument;
  getFormResponse?: () => TAlterFormResponseSnapshot;
  applyFormResponseDraft?: (
    draft: TAlterFormResponseDraft
  ) => { applied: number; skipped: number; /** 넣기 전 값으로 되돌린다(저장 전) */ undo?: () => void };
  getActivity?: () => TAlterActivitySnapshot;
  applyActivityDraft?: (
    draft: TAlterActivityDraft
  ) => { applied: boolean };
  getForm?: () => TAlterFormSnapshot;
  applyFormDraft?: (draft: TAlterFormDraft) => { applied: boolean };
  /** 열린 발표에 초안을 넣는다. 발표가 아직 열리지 않았으면 null */
  applyDeckDraft?: (draft: TDeckDraft & { title: string }) => Promise<TDraftPlaced | null>;
  getAssessmentGradeContext?: () => TAlterAssessmentGradeContext;
  getAssessmentGradeRows?: () => TAlterAssessmentGradeRow[];
  applyGradeDraft?: (
    draft: TAlterAssessmentGradeDraft,
    opts?: { fillEmptyOnly?: boolean }
  ) =>
    | { applied: boolean; appliedCount?: number; skipped?: number }
    | Promise<{ applied: boolean; appliedCount?: number; skipped?: number }>;
  suggestedSkills: TAlterSkillId[];
};

type AlterContextValue = {
  isOpen: boolean;
  /** 활동 AI 챗봇과 같은 전체 화면 오버레이 */
  isFullscreen: boolean;
  /** 패널이 닫혀 있어도 진행 중인 작업이 있으면 true */
  isWorking: boolean;
  /** 닫힌 동안 결과가 도착했는지 (다시 열면 확인) */
  hasBackgroundResult: boolean;
  close: () => void;
  toggle: () => void;
  /** 알림에서 Alter 대화를 열 때 넘기는 id */
  pendingConversationId: string | null;
  openAlterConversation: (conversationId: string) => void;
  clearPendingConversation: () => void;
  toggleFullscreen: () => void;
  setIsWorking: (v: boolean) => void;
  setHasBackgroundResult: (v: boolean) => void;
  pageContext: TAlterPageContext | null;
  /**
   * 페이지 컨텍스트 등록. 반환된 cleanup만 자신의 등록을 해제한다
   * (다른 화면/StrictMode cleanup이 최신 등록을 지우지 않도록).
   */
  registerPageContext: (ctx: TAlterPageContext) => () => void;
};

const AlterContext = createContext<AlterContextValue | null>(null);

export const AlterProvider = ({ children }: { children: ReactNode }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [hasBackgroundResult, setHasBackgroundResult] = useState(false);
  const [pageContext, setPageContext] = useState<TAlterPageContext | null>(null);
  const [pendingConversationId, setPendingConversationId] = useState<
    string | null
  >(null);
  // 화면 문맥은 쌓아 둔다: 뒤에 올린 화면이 내려가면 아직 떠 있는 앞 화면의 문맥으로 돌아간다(#2598: 고치기 창이 닫히면 보드 문맥이 비었다).
  const pageContextStackRef = useRef<{ id: number; ctx: TAlterPageContext }[]>([]); const pageContextOwnerRef = useRef(0);

  const close = useCallback(() => {
    setIsOpen(false);
    setIsFullscreen(false);
  }, []);
  const toggle = useCallback(() => {
    setIsOpen((v) => {
      if (v) setIsFullscreen(false);
      else setHasBackgroundResult(false);
      return !v;
    });
  }, []);
  const toggleFullscreen = useCallback(
    () => setIsFullscreen((v) => !v),
    []
  );
  const openAlterConversation = useCallback((conversationId: string) => {
    const id = String(conversationId || "").trim();
    if (!id) return;
    setPendingConversationId(id);
    setHasBackgroundResult(false);
    setIsOpen(true);
  }, []);
  const clearPendingConversation = useCallback(
    () => setPendingConversationId(null),
    []
  );
  const registerPageContext = useCallback((ctx: TAlterPageContext) => {
    const ownerId = ++pageContextOwnerRef.current;
    pageContextStackRef.current = [...pageContextStackRef.current, { id: ownerId, ctx }];
    setPageContext(ctx);
    return () => {
      pageContextStackRef.current = pageContextStackRef.current.filter((entry) => entry.id !== ownerId);
      setPageContext(pageContextStackRef.current[pageContextStackRef.current.length - 1]?.ctx ?? null);
    };
  }, []);

  const value = useMemo(
    () => ({
      isOpen,
      isFullscreen,
      isWorking,
      hasBackgroundResult,
      close,
      toggle,
      toggleFullscreen,
      pendingConversationId,
      openAlterConversation,
      clearPendingConversation,
      setIsWorking,
      setHasBackgroundResult,
      pageContext,
      registerPageContext,
    }),
    [
      isOpen,
      isFullscreen,
      isWorking,
      hasBackgroundResult,
      close,
      toggle,
      toggleFullscreen,
      pendingConversationId,
      openAlterConversation,
      clearPendingConversation,
      pageContext,
      registerPageContext,
    ]
  );

  return (
    <AlterContext.Provider value={value}>{children}</AlterContext.Provider>
  );
};

/** Provider 밖(사이드바 등)에서도 부를 수 있는 판. 없으면 null. */
export const useAlterOptional = () => useContext(AlterContext);

export const useAlter = () => {
  const ctx = useContext(AlterContext);
  if (!ctx) {
    throw new Error("useAlter must be used within AlterProvider");
  }
  return ctx;
};
