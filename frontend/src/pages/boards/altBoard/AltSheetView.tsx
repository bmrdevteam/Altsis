import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import style from "./altBoard.module.scss";
import { TAltForm, TAltFormField, TAssessmentData } from "types/altForm";
import { TAltSheetRow, TApprovalListStats } from "types/altSheet";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAuth } from "contexts/authContext";
import useOutsideClick from "hooks/useOutsideClick";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import {
  MarkdownEditor,
  MarkdownWysiwygView,
} from "components/markdown";
import {
  canCancelLastApproval,
  getCirculationConfig,
  isApprovalLocked,
  isCurrentApprover,
  normalizeApprovalValue,
} from "utils/approvalLine";
import { TBoard } from "types/board";
import ApprovalCirculationPicker, {
  approvalCandidatesForForm,
  circulationCandidatesForBoard,
} from "./ApprovalCirculationPicker";
import { NO_PRINT_CLASS, printArea } from "utils/printArea";
import {
  hideFieldLabelsOnPrint,
  sheetFieldLabelClass,
  sheetPrintRootClass,
} from "./sheetPrintChrome";
import { DateRange } from "components/dateRangeFilter/DateRangeFilterDropdown";
import { FilterCollapseToggle } from "../CollapsibleFilterBar";
import { FILTER_BAR_OPEN_KEYS, useFilterBarOpen } from "../filterBarOpen";
import RecordsListFilterBar, {
  TRecordsViewCounts,
  TRecordsViewFilter,
} from "./RecordsListFilterBar";
import SheetDetailFilterBar, {
  TSheetColumnChip,
} from "./SheetDetailFilterBar";
import {
  hasSheetFieldFilters,
  rowMatchesFieldFilters,
  SUBMITTED_AT_FILTER_KEY,
} from "./sheetRowFilter";
import SheetTimetableView, {
  getTimetableAxisFields,
} from "./SheetTimetableView";
import SheetSummaryView from "./SheetSummaryView";
import SheetApprovalListView from "./SheetApprovalListView";
import SheetApprovalDocSection from "./SheetApprovalDocSection";
import SheetAssessmentSection from "./SheetAssessmentSection";
import FieldAssessmentInline, {
  TGradeDraft,
} from "./FieldAssessmentInline";
import useRegisterAlterAssessmentGrade from "hooks/useRegisterAlterAssessmentGrade";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import FilePreviewModal from "./FilePreviewModal";
import { FormImageAnswerView } from "./FormImageAnswer";
import { FormLocationAnswerView } from "./FormLocationAnswer";
import { formatSpecialAnswer, isFormImageAnswer } from "./formSpecialAnswer";
import FormFileAnswerList from "./FormFileAnswerList";
import { TFormFileRef } from "./formFilePreview";
import { buildSheetChatSnapshot } from "utils/alterChatSnapshot";
import {
  fileAnswerLabel,
  isFileAnswerFile,
  isFileAnswerLink,
  linkDisplayTitle,
  sanitizeHttpUrl,
} from "./formDocLink";
import FormAiChatField from "./FormAiChatField";
import SheetAiChatView from "./SheetAiChatView";
import { formatAiChatCell, isAiChatFieldType, parseAiChatSummary } from "./formAiChat";
import { formatReadableValue } from "./formFieldDisplay";
import {
  canReuseViewedDocument,
  copyRowDataForReuse,
  filterReusedPickPeople,
  formatReusedDroppedNotice,
} from "./reuseResponseDraft";
import { getRequiredResponseCount } from "./activityStatusVisual";
import {
  getOpenOccurrences,
  hasSubmittedOccurrence,
  isWeekdayScheduleEnabled,
  isWithinFormPeriod,
} from "./weekdaySchedule";
import { isDraftSheetRow } from "./sheetRowDraft";
import { getMyAltBoardRole, isFormRespondent } from "./formAccess";

type Props = {
  forms: TAltForm[];
  canManage: boolean;
  canDeleteAnyRow: boolean;
  /** 양식별 기록 전체 보기. 없으면 canManage */
  canViewAllRowsForForm?: (form: TAltForm) => boolean;
  initialFormId?: string;
  /** 문서 보기에서 이 행을 연다 */
  initialRowId?: string | null;
  /** 해당 행을 문서 보기 편집 모드로 연다 */
  initialEdit?: boolean;
  onInitialEditConsumed?: () => void;
  onFormSelect?: (formId: string) => void;
  onFormDeselect?: () => void;
  onCopySheetLink?: (formId: string) => void;
  /** 기록 열람 후 목록 unreadResponseCount 낙관적 갱신 */
  onUnreadCleared?: (formId: string) => void;
  boardName?: string;
  board: TBoard;
  /** 보고 있는 문서 내용으로 새 응답 작성 화면을 연다 */
  onReuseDocument?: (
    formId: string,
    data: Record<string, any>,
    notice: string | null
  ) => void;
};

type SortConfig = {
  fieldId: string;
  direction: "asc" | "desc";
} | null;

type TSheetViewMode =
  | "table"
  | "doc"
  | "timetable"
  | "summary"
  | "aiChat"
  | "approval";

const SHEET_VIEW_MODES: TSheetViewMode[] = [
  "table",
  "doc",
  "timetable",
  "summary",
  "aiChat",
  "approval",
];

const formSupportsTimetable = (form: TAltForm | undefined) => {
  if (!form) return false;
  const { dateFields, periodFields } = getTimetableAxisFields(
    form.fields || []
  );
  return dateFields.length > 0 && periodFields.length > 0;
};

const formSupportsAiChatView = (
  form: TAltForm | undefined,
  canViewAll: boolean
) =>
  !!canViewAll &&
  !!form?.fields?.some((field) => isAiChatFieldType(field.type));

const formSupportsApproval = (form: TAltForm | undefined) =>
  !!form?.fields?.some((field) => field.type === "approval");

const SHEET_NON_EDITABLE_FIELD_TYPES = new Set([
  "multiDate",
  "multiSelect",
  "userSelect",
  "file",
  "link",
  "checkbox",
  "rating",
  "scale",
  "counter",
  "approval",
  "circulation",
  "content",
  "aiChat",
  "signature",
  "drawing",
  "location",
]);

const readStoredViewMode = (formId: string): TSheetViewMode | null => {
  try {
    const stored = localStorage.getItem(`altSheet_${formId}_viewMode`);
    if (stored && SHEET_VIEW_MODES.includes(stored as TSheetViewMode)) {
      return stored as TSheetViewMode;
    }
  } catch {
    /* ignore */
  }
  return null;
};

const writeStoredViewMode = (formId: string, mode: TSheetViewMode) => {
  try {
    localStorage.setItem(`altSheet_${formId}_viewMode`, mode);
  } catch {
    /* ignore */
  }
};

const resolveViewMode = (
  formId: string,
  form: TAltForm | undefined,
  mode?: TSheetViewMode,
  canViewAll = false
): TSheetViewMode => {
  const next = mode ?? readStoredViewMode(formId) ?? "doc";
  if (next === "timetable" && !formSupportsTimetable(form)) return "doc";
  if (next === "aiChat" && !formSupportsAiChatView(form, canViewAll)) {
    return "doc";
  }
  if (next === "approval" && !formSupportsApproval(form)) return "doc";
  return next;
};

const formMatchesKeyword = (form: TAltForm, keyword: string) => {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return true;
  return (
    (form.title || "").toLowerCase().includes(kw) ||
    (form.description || "").toLowerCase().includes(kw)
  );
};

const formMatchesRecordsFilter = (
  form: TAltForm,
  filter: Exclude<TRecordsViewFilter, "">
) => {
  if (filter === "shared") return !!form.settings.shareResponses;
  if (filter === "quiz") return !!form.settings.quizMode;
  if (filter === "assessment") return !!form.settings.assessmentMode;
  if (filter === "approval")
    return form.fields.some((f) => f.type === "approval");
  if (filter === "direct") return !!form.settings.directInputMode;
  return true;
};

const AltSheetView = ({
  forms,
  canManage,
  canDeleteAnyRow,
  canViewAllRowsForForm,
  initialFormId,
  initialRowId,
  initialEdit,
  onInitialEditConsumed,
  onFormSelect,
  onFormDeselect,
  onCopySheetLink,
  onUnreadCleared,
  boardName,
  board,
  onReuseDocument,
}: Props) => {
  const { AltFormAPI, AltSheetRowAPI, PostAPI } = useAPIv2();
  const { currentUser, currentRegistration } = useAuth();
  const circulationCandidates = useMemo(
    () => circulationCandidatesForBoard(board),
    [board]
  );

  const handleEditorImageUpload = async (
    file: File
  ): Promise<string | null> => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      const result = await PostAPI.CUploadPostFile({ data: formData });
      return `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(result.key)}`;
    } catch (err) {
      ALERT_ERROR(err);
      return null;
    }
  };

  const [selectedFormId, setSelectedFormId] = useState<string>(
    initialFormId || ""
  );
  const [rows, setRows] = useState<TAltSheetRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const markedOpenRef = useRef<string | null>(null);

  // 시트 상세 진입 시 열람 시각 기록 (unread 기준점)
  useEffect(() => {
    if (!selectedFormId) {
      markedOpenRef.current = null;
      return;
    }
    const opened = forms.find((f) => f._id === selectedFormId);
    if (!(opened ? canViewAllRowsForForm?.(opened) ?? canManage : canManage)) {
      return;
    }
    if (markedOpenRef.current === selectedFormId) return;
    markedOpenRef.current = selectedFormId;
    onUnreadCleared?.(selectedFormId);
    AltFormAPI.UAltFormSheetOpened({ params: { _id: selectedFormId } }).catch(
      () => {
        /* 열람 기록 실패해도 시트 조회는 유지 */
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs unstable
  }, [selectedFormId, canManage]);

  // 인라인 편집 상태
  const [editingCell, setEditingCell] = useState<{
    rowId: string;
    fieldId: string;
  } | null>(null);
  const [editValue, setEditValue] = useState("");

  // 검색·정렬·표시 항목
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set());

  // 승인 사유 입력
  const [approvalReason, setApprovalReason] = useState<
    Record<string, string>
  >({});

  // 뷰 모드: 테이블 / 문서 / 시간표 (양식별 localStorage 기억)
  const [viewMode, setViewMode] = useState<TSheetViewMode>(() => {
    if (initialRowId) return "doc";
    if (!initialFormId) return "doc";
    const form = forms.find((f) => f._id === initialFormId);
    return resolveViewMode(
      initialFormId,
      form,
      undefined,
      form ? canViewAllRowsForForm?.(form) ?? canManage : false
    );
  });
  const appliedInitialRowRef = useRef<string | null>(null);
  const [approvalOpenRowId, setApprovalOpenRowId] = useState<string | null>(
    null
  );
  /** 결재 보기: 일괄 인쇄로 체크한 문서 id */
  const [approvalPrintIds, setApprovalPrintIds] = useState<string[]>([]);
  /** 결재 보기: 인쇄 직전에 본문까지 받아 둔 행 */
  const [approvalPrintRows, setApprovalPrintRows] = useState<TAltSheetRow[]>(
    []
  );
  const [approvalStats, setApprovalStats] =
    useState<TApprovalListStats | null>(null);
  /** 결재 보기 목록을 처음부터 다시 받게 하는 값 */
  const [approvalReloadKey, setApprovalReloadKey] = useState(0);

  const handleApprovalPrintSelection = useCallback((next: string[]) => {
    setApprovalPrintIds((prev) =>
      prev.length === next.length && prev.every((id, i) => id === next[i])
        ? prev
        : next
    );
  }, []);

  const viewModeMenu = useOutsideClick();
  const moreMenu = useOutsideClick();
  const csvFileRef = useRef<HTMLInputElement>(null);
  const applyViewMode = (formId: string, mode: TSheetViewMode) => {
    setViewMode(mode);
    writeStoredViewMode(formId, mode);
  };

  const openForm = (formId: string, mode?: TSheetViewMode) => {
    const form = forms.find((f) => f._id === formId);
    const resolved = resolveViewMode(
      formId,
      form,
      mode,
      form ? canViewAllRowsForForm?.(form) ?? canManage : false
    );
    applyViewMode(formId, resolved);
    setSelectedFormId(formId);
    onFormSelect?.(formId);
  };

  // 문서 뷰 편집 상태
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [docEditData, setDocEditData] = useState<Record<string, any>>({});
  const [pendingDocEditRowId, setPendingDocEditRowId] = useState<string | null>(
    null
  );
  /** 문서 보기: 필터된 행 기준 현재 index */
  const [docIndex, setDocIndex] = useState(0);
  /** 문서 보기: 키워드 검색 (머지 UI와 동일) */
  const [docKeyword, setDocKeyword] = useState("");
  /** 항목별 세부 필터 (응답자·필드 텍스트 / 날짜 기간) */
  const [textFilters, setTextFilters] = useState<Record<string, string>>({});
  const [dateFilters, setDateFilters] = useState<Record<string, DateRange>>(
    {}
  );
  /** 기록 목록: 검색·칩 필터 */
  const [recordsKeyword, setRecordsKeyword] = useState("");
  const [recordsFilter, setRecordsFilter] = useState<TRecordsViewFilter>("");
  const { open: recordsFilterOpen, onToggle: toggleRecordsFilter } =
    useFilterBarOpen(FILTER_BAR_OPEN_KEYS.records);
  const { open: sheetFilterOpen, onToggle: toggleSheetFilter } =
    useFilterBarOpen(FILTER_BAR_OPEN_KEYS.sheet);

  // 응답 삭제 확인
  const [deleteTargetRow, setDeleteTargetRow] = useState<TAltSheetRow | null>(
    null
  );
  const [isDeletingRow, setIsDeletingRow] = useState(false);

  /** 인쇄: printArea로 현재 보기 영역만 격리 */
  const listPrintRootRef = useRef<HTMLDivElement>(null);
  const docPrintRootRef = useRef<HTMLDivElement>(null);
  const tablePrintRootRef = useRef<HTMLDivElement>(null);
  const timetablePrintRootRef = useRef<HTMLDivElement>(null);
  const summaryPrintRootRef = useRef<HTMLDivElement>(null);
  const aiChatPrintRootRef = useRef<HTMLDivElement>(null);
  const approvalPrintRootRef = useRef<HTMLDivElement>(null);
  const docBatchPrintRootRef = useRef<HTMLDivElement>(null);
  const approvalInflight = useRef(new Set<string>());
  /** 문서 보기 일괄 인쇄: DOM 마운트 후 print */
  const [docBatchPrintActive, setDocBatchPrintActive] = useState(false);
  const [previewFile, setPreviewFile] = useState<TFormFileRef | null>(null);
  const [aiChatPreview, setAiChatPreview] = useState<{
    field: TAltFormField;
    row?: TAltSheetRow;
    sessionId?: string;
  } | null>(null);
  const [aiChatReloadNonce, setAiChatReloadNonce] = useState(0);
  const [deletingAiChat, setDeletingAiChat] = useState(false);

  const selectedForm = forms.find((f) => f._id === selectedFormId);
  const formAllowsAllRows = (form: TAltForm) =>
    canViewAllRowsForForm?.(form) ?? canManage;
  const canManageSelected = selectedForm
    ? formAllowsAllRows(selectedForm)
    : canManage;

  const refreshSheetRows = () => {
    if (!selectedFormId) return;
    if (viewMode === "approval") {
      setApprovalReloadKey((k) => k + 1);
      return;
    }
    AltSheetRowAPI.RAltSheetRows({ query: { form: selectedFormId } })
      .then(({ rows: loadedRows }) => setRows(loadedRows))
      .catch((err) => ALERT_ERROR(err));
  };

  const previewSessionId =
    aiChatPreview?.sessionId ||
    parseAiChatSummary(
      aiChatPreview?.row?.data?.[aiChatPreview.field._id]
    )?.sessionId;

  const handleDeleteAiChatSession = async (sessionId: string) => {
    if (!selectedForm || !sessionId || deletingAiChat) return;
    if (
      !window.confirm(
        "이 대화를 삭제할까요? 삭제하면 기록에서 다시 볼 수 없습니다."
      )
    ) {
      return;
    }
    setDeletingAiChat(true);
    try {
      await AltFormAPI.DFormAiChatSession({
        params: { _id: selectedForm._id, sessionId },
      });
      setAiChatPreview(null);
      setAiChatReloadNonce((n) => n + 1);
      refreshSheetRows();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setDeletingAiChat(false);
    }
  };

  const handleSheetPrint = () => {
    if (!selectedFormId) {
      printArea(listPrintRootRef.current);
      return;
    }
    if (viewMode === "doc") {
      printArea(docPrintRootRef.current);
      return;
    }
    if (viewMode === "timetable") {
      printArea(timetablePrintRootRef.current);
      return;
    }
    if (viewMode === "summary") {
      printArea(summaryPrintRootRef.current);
      return;
    }
    if (viewMode === "aiChat") {
      printArea(aiChatPrintRootRef.current);
      return;
    }
    if (viewMode === "approval") {
      printArea(approvalPrintRootRef.current);
      return;
    }
    // 테이블: 조회된(필터·정렬) 전체
    printArea(tablePrintRootRef.current);
  };

  // 표시할 필드: 문서(content) 제외. 관리자는 전체, 응답자는 respondent + visibleToRespondent
  const allVisibleFields: TAltFormField[] = selectedForm
    ? (canManageSelected
        ? selectedForm.fields
        : selectedForm.fields.filter(
            (f) =>
              f.permission === "respondent" ||
              (f.permission === "owner" &&
                (f.visibleToRespondent || selectedForm.settings.showOwnerFields))
          )
      ).filter((f) => f.type !== "content")
    : [];

  const visibleFields = allVisibleFields.filter(
    (f) => !hiddenColumns.has(f._id)
  );
  const contentFields = visibleFields.filter((f) => f.type !== "approval");
  const approvalFields = visibleFields.filter((f) => f.type === "approval");

  // 퀴즈 모드 여부
  const isQuiz = selectedForm?.settings.quizMode;
  const isAssessment = !!selectedForm?.settings.assessmentMode;

  const supportsTimetable = useMemo(
    () => formSupportsTimetable(selectedForm),
    [selectedForm]
  );
  const supportsAiChatView = useMemo(
    () => formSupportsAiChatView(selectedForm, canManageSelected),
    [selectedForm, canManageSelected]
  );
  const supportsApproval = useMemo(
    () => formSupportsApproval(selectedForm),
    [selectedForm]
  );

  useEffect(() => {
    if (!supportsTimetable && viewMode === "timetable") {
      setViewMode("doc");
      if (selectedFormId) writeStoredViewMode(selectedFormId, "doc");
    }
  }, [supportsTimetable, viewMode, selectedFormId]);

  useEffect(() => {
    if (!supportsAiChatView && viewMode === "aiChat") {
      setViewMode("doc");
      if (selectedFormId) writeStoredViewMode(selectedFormId, "doc");
    }
  }, [supportsAiChatView, viewMode, selectedFormId]);

  useEffect(() => {
    if (!supportsApproval && viewMode === "approval") {
      setViewMode("doc");
      if (selectedFormId) writeStoredViewMode(selectedFormId, "doc");
    }
  }, [supportsApproval, viewMode, selectedFormId]);

  // 평가 채점 초안 (문서 보기)
  const [gradeDraft, setGradeDraft] = useState<TGradeDraft>({
    byField: {},
    final: {},
  });
  const [isSavingGrade, setIsSavingGrade] = useState(false);

  // 양식 전환 시 검색·정렬·표시 항목 복원/초기화
  useEffect(() => {
    if (!selectedFormId) return;
    const stored = localStorage.getItem(
      `altSheet_${selectedFormId}_hiddenColumns`
    );
    if (stored) {
      try {
        setHiddenColumns(new Set(JSON.parse(stored)));
      } catch {
        setHiddenColumns(new Set());
      }
    } else {
      setHiddenColumns(new Set());
    }
    setSortConfig(null);
    setDocKeyword("");
    setTextFilters({});
    setDateFilters({});
  }, [selectedFormId]);

  useEffect(() => {
    if (!selectedFormId) return;
    localStorage.setItem(
      `altSheet_${selectedFormId}_hiddenColumns`,
      JSON.stringify(Array.from(hiddenColumns))
    );
  }, [hiddenColumns, selectedFormId]);

  // 결재 보기는 목록이 쪽 단위로 직접 받으므로 전체 행(본문 포함)을 받지 않는다
  const needsFullRows = viewMode !== "approval";

  useEffect(() => {
    if (!selectedFormId) return;
    if (!needsFullRows) {
      setRows([]);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    AltSheetRowAPI.RAltSheetRows({ query: { form: selectedFormId } })
      .then(({ rows: loadedRows }) => {
        if (!cancelled) setRows(loadedRows);
      })
      .catch((err) => {
        if (!cancelled) ALERT_ERROR(err);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs unstable
  }, [selectedFormId, needsFullRows]);

  useEffect(() => {
    setApprovalStats(null);
    setApprovalPrintIds([]);
    setApprovalPrintRows([]);
  }, [selectedFormId]);

  // 결재 보기: 다시 쓰기 판단용 내 응답만 따로 받는다 (전체 행을 받지 않으므로)
  const [myApprovalModeRows, setMyApprovalModeRows] = useState<
    TAltSheetRow[]
  >([]);
  useEffect(() => {
    if (!selectedFormId || needsFullRows) {
      setMyApprovalModeRows([]);
      return;
    }
    let cancelled = false;
    AltSheetRowAPI.RAltSheetRowMy({ query: { form: selectedFormId } })
      .then(({ rows: mine }) => {
        // 전체 조회(find)와 같게 제출본만
        if (!cancelled) setMyApprovalModeRows(mine.filter((r) => !r.isDraft));
      })
      .catch((err) => {
        if (!cancelled) ALERT_ERROR(err);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs unstable
  }, [selectedFormId, needsFullRows, approvalReloadKey]);

  const truncatePreview = (text: string, max = 80): string => {
    const plain = text.replace(/\s+/g, " ").trim();
    if (plain.length <= max) return plain;
    return `${plain.slice(0, max)}…`;
  };

  /** CSV 내보내기용: base64 등 무거운 데이터 제거, 가독 가능한 텍스트 유지 */
  const sanitizeForCsvExport = (value: string): string => {
    let text = value;

    // 마크다운 이미지(data URI)
    text = text.replace(/!\[[^\]]*\]\(data:[^)]+\)/g, "[이미지]");
    // 마크다운 링크(data URI)
    text = text.replace(/\[[^\]]*\]\(data:[^)]+\)/g, "[첨부데이터]");
    // HTML img(data URI)
    text = text.replace(
      /<img\b[^>]*\bsrc=["']data:[^"']+["'][^>]*>/gi,
      "[이미지]"
    );
    // HTML table → 탭 구분 텍스트
    text = text.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_, tableHtml) => {
      const rows: string[] = [];
      for (const rowMatch of tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const cells: string[] = [];
        for (const cellMatch of rowMatch[1].matchAll(
          /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
        )) {
          cells.push(
            cellMatch[1]
              .replace(/<[^>]+>/g, " ")
              .replace(/[^\S\n]+/g, " ")
              .trim()
          );
        }
        if (cells.length > 0) rows.push(cells.join("\t"));
      }
      return rows.join("\n");
    });
    // 남은 HTML 태그 제거(내용은 유지)
    text = text.replace(/<br\s*\/?>/gi, "\n");
    text = text.replace(/<\/?(p|div|h[1-6]|li|blockquote)[^>]*>/gi, "\n");
    text = text.replace(/<[^>]+>/g, "");

    // 노출된 data URI blob
    text = text.replace(/data:image\/[^;,\s]+;[^,\s"')]+,[^)\s"'>]+/gi, "[이미지]");
    text = text.replace(/data:[^;,\s]+;[^,\s"')]+,[^)\s"'>]+/gi, "[첨부데이터]");

    // 같은 줄 공백 정리, 과도한 빈 줄만 축소(의도적 줄바꿈은 유지)
    text = text.replace(/[^\S\n]+/g, " ");
    text = text.replace(/\n{3,}/g, "\n\n");

    return text.trim();
  };

  const formatCellValue = (value: any, field?: TAltFormField): string => {
    if (value === null || value === undefined) return "";

    if (field?.type === "aiChat") {
      return formatAiChatCell(value);
    }

    if (field?.type === "userSelect" && typeof value === "object") {
      return value.userName
        ? `${value.userName}(${value.userId || ""})`
        : "";
    }

    if (field?.type === "circulation" && Array.isArray(value)) {
      return value
        .map((u: any) =>
          u?.userName ? `${u.userName}(${u.userId || ""})` : u?.userId || ""
        )
        .filter(Boolean)
        .join(", ");
    }

    if (field?.type === "approval" && typeof value === "object") {
      const overall = value.overallStatus || value.status || "";
      const statusLabels: Record<string, string> = {
        pending: "대기",
        approved: "승인",
        rejected: "반려",
      };
      if (value.version === 2 && Array.isArray(value.steps)) {
        const parts = value.steps.map(
          (s: any) =>
            `${s.label}:${statusLabels[s.status] || s.status || ""}${
              s.approver?.userName ? `(${s.approver.userName})` : ""
            }`
        );
        return `${statusLabels[overall] || overall} | ${parts.join(" → ")}`;
      }
      const approverName = value.approver?.userName || "";
      return `${statusLabels[overall] || overall} (${approverName})`;
    }

    if (field?.type === "rating") {
      return value ? `${"★".repeat(Number(value))}` : "";
    }

    const special = formatSpecialAnswer(field?.type, value);
    if (special !== null) return special;

    if (field?.type === "date" && value) {
      const d = new Date(value + "T00:00:00");
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString("ko-KR", {
          year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
        });
      }
    }

    if (field?.type === "multiDate" && Array.isArray(value)) {
      const thisYear = new Date().getFullYear();
      return value
        .map((v: string) => {
          const d = new Date(v + "T00:00:00");
          if (!isNaN(d.getTime())) {
            const opts: Intl.DateTimeFormatOptions = {
              month: "2-digit", day: "2-digit", weekday: "short",
            };
            if (d.getFullYear() !== thisYear) {
              opts.year = "numeric";
            }
            return d.toLocaleDateString("ko-KR", opts);
          }
          return v;
        })
        .join(", ");
    }

    if (field?.type === "link" && typeof value === "object" && value?.url) {
      return value.title || value.ogTitle || value.url;
    }

    if (field?.type === "file" && Array.isArray(value)) {
      return value.map((f: any) => fileAnswerLabel(f)).filter(Boolean).join(", ");
    }

    if (field?.type === "time" && value) {
      return value;
    }

    if (Array.isArray(value)) return formatReadableValue(value);
    if (typeof value === "boolean") return value ? "Y" : "N";
    if (typeof value === "object") return formatReadableValue(value);
    return String(value);
  };

  // CSV 내보내기용: 날짜/복수만 원본 유지, 나머지는 기존 화면 포맷
  const exportCellValue = (value: any, field?: TAltFormField): string => {
    if (value === null || value === undefined) return "";
    if (field?.type === "multiDate" && Array.isArray(value)) {
      return value.join(",");
    }
    if (field?.type === "date") {
      return value ? String(value) : "";
    }
    if (
      (field?.type === "multiSelect" || field?.type === "checkbox") &&
      Array.isArray(value)
    ) {
      return value.join(",");
    }
    const formatted = formatCellValue(value, field);
    if (
      field?.type === "docResponse" ||
      field?.type === "textarea" ||
      field?.type === "content"
    ) {
      return sanitizeForCsvExport(formatted);
    }
    return formatted;
  };

  const docKeywordPlaceholder = useMemo(() => {
    const labels = allVisibleFields.slice(0, 3).map((f) => f.label);
    if (labels.length === 0) return "키워드 검색 (응답자, 내용)";
    return `키워드 검색 (${labels.join(", ")} 등)`;
  }, [allVisibleFields]);

  const clearKeywordAndFieldFilters = () => {
    setDocKeyword("");
    setTextFilters({});
    setDateFilters({});
  };

  const clearSearchAndSort = () => {
    clearKeywordAndFieldFilters();
    setSortConfig(null);
  };

  const sheetFilterFields = useMemo(
    () => [
      ...allVisibleFields.map((f) => ({
        key: f._id,
        label: f.label || "항목",
        type: f.type,
      })),
      { key: SUBMITTED_AT_FILTER_KEY, label: "제출일", type: "date" },
    ],
    [allVisibleFields]
  );

  const toggleColumnVisibility = (fieldId: string) => {
    setHiddenColumns((prev) => {
      const next = new Set(prev);
      if (next.has(fieldId)) next.delete(fieldId);
      else next.add(fieldId);
      return next;
    });
  };

  const showAllColumns = () => setHiddenColumns(new Set());

  const showRespondentCol = !hiddenColumns.has("_respondent");
  const showSubmittedAtCol = !hiddenColumns.has("_submittedAt");
  const showFormTitle = !hiddenColumns.has("_formTitle");
  const hidePrintFieldLabels = hideFieldLabelsOnPrint(showFormTitle);
  const fieldLabelPrintClass = sheetFieldLabelClass(
    style.questionLabel,
    hidePrintFieldLabels
  );

  const columnChips: TSheetColumnChip[] = useMemo(
    () => [
      { fieldId: "_formTitle", label: "활동 제목" },
      { fieldId: "_respondent", label: "응답자" },
      ...allVisibleFields.map((f) => ({
        fieldId: f._id,
        label: f.label,
      })),
      { fieldId: "_submittedAt", label: "제출일" },
    ],
    [allVisibleFields]
  );

  const sortFieldOptions = useMemo(() => {
    const options: { fieldId: string; label: string }[] = [
      { fieldId: "_respondent", label: "응답자" },
      ...allVisibleFields.map((f) => ({ fieldId: f._id, label: f.label })),
    ];
    if (isQuiz) {
      options.push({ fieldId: "_quiz_score", label: "점수" });
    }
    options.push({ fieldId: "_submittedAt", label: "제출일" });
    return options;
  }, [allVisibleFields, isQuiz]);

  /** 키워드 검색 적용 */
  const keywordRows = useMemo(() => {
    const kw = docKeyword.trim().toLowerCase();
    if (!kw) return rows;
    return rows.filter((row) => {
      if ((row._respondentName || "").toLowerCase().includes(kw)) return true;
      if ((row._respondentId || "").toLowerCase().includes(kw)) return true;
      if (row._submittedAt) {
        const submittedRaw = String(row._submittedAt).toLowerCase();
        if (submittedRaw.includes(kw)) return true;
        const submittedLabel = new Date(row._submittedAt)
          .toLocaleString("ko-KR", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            weekday: "short",
            hour: "2-digit",
            minute: "2-digit",
          })
          .toLowerCase();
        if (submittedLabel.includes(kw)) return true;
      }
      for (const field of allVisibleFields) {
        const cellValue = row.data[field._id];
        if (cellValue === null || cellValue === undefined) continue;
        if (
          String(formatCellValue(cellValue, field))
            .toLowerCase()
            .includes(kw)
        ) {
          return true;
        }
      }
      return false;
    });
  }, [rows, docKeyword, allVisibleFields]);

  // 검색·항목 필터·정렬된 행 (표시 칩은 컬럼만 제어)
  const filteredRows = useMemo(() => {
    let result = keywordRows;
    if (hasSheetFieldFilters(textFilters, dateFilters)) {
      result = result.filter((row) =>
        rowMatchesFieldFilters(
          row,
          textFilters,
          dateFilters,
          allVisibleFields,
          formatCellValue
        )
      );
    }

    if (sortConfig) {
      const { fieldId, direction } = sortConfig;
      result = [...result].sort((a, b) => {
        let aVal: any;
        let bVal: any;

        if (fieldId === "_respondent") {
          aVal = a._respondentName || "";
          bVal = b._respondentName || "";
        } else if (fieldId === "_submittedAt") {
          aVal = a._submittedAt || "";
          bVal = b._submittedAt || "";
        } else if (fieldId === "_quiz_score") {
          aVal = a.data?._quiz_score ?? -1;
          bVal = b.data?._quiz_score ?? -1;
        } else {
          const field = allVisibleFields.find((f) => f._id === fieldId);
          aVal = a.data[fieldId];
          bVal = b.data[fieldId];
          if (field?.type === "approval") {
            aVal = normalizeApprovalValue(aVal, field)?.overallStatus || "";
            bVal = normalizeApprovalValue(bVal, field)?.overallStatus || "";
          } else {
            if (Array.isArray(aVal)) aVal = aVal.join(",");
            if (Array.isArray(bVal)) bVal = bVal.join(",");
          }
          aVal = aVal ?? "";
          bVal = bVal ?? "";
        }

        if (typeof aVal === "number" && typeof bVal === "number") {
          return direction === "asc" ? aVal - bVal : bVal - aVal;
        }
        const cmp = String(aVal).localeCompare(String(bVal), "ko");
        return direction === "asc" ? cmp : -cmp;
      });
    }

    return result;
  }, [keywordRows, sortConfig, allVisibleFields, textFilters, dateFilters]);

  const batchPrintRows =
    viewMode === "approval" ? approvalPrintRows : filteredRows;

  /** 결재 보기: 체크한 문서를 본문까지 받아 일괄 인쇄 */
  const handleApprovalBatchPrint = async () => {
    if (approvalPrintIds.length === 0) {
      window.alert("인쇄할 문서를 선택하세요.");
      return;
    }
    if (
      approvalPrintIds.length > 30 &&
      !window.confirm(
        `선택한 문서 ${approvalPrintIds.length}건을 일괄 인쇄합니다. 계속할까요?`
      )
    ) {
      return;
    }
    try {
      const { rows: fullRows } = await AltSheetRowAPI.RAltSheetRows({
        query: { form: selectedFormId, ids: approvalPrintIds.join(",") },
      });
      const byId = new Map(fullRows.map((r) => [String(r._id), r]));
      const ordered = approvalPrintIds
        .map((id) => byId.get(id))
        .filter((r): r is TAltSheetRow => !!r);
      if (ordered.length === 0) {
        window.alert("인쇄할 응답이 없습니다.");
        return;
      }
      setApprovalPrintRows(ordered);
      setDocBatchPrintActive(true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleDocBatchPrint = () => {
    if (viewMode === "approval") {
      handleApprovalBatchPrint();
      return;
    }
    if (batchPrintRows.length === 0) {
      window.alert("인쇄할 응답이 없습니다.");
      return;
    }
    if (
      batchPrintRows.length > 30 &&
      !window.confirm(
        `필터된 응답 ${batchPrintRows.length}건을 일괄 인쇄합니다. 계속할까요?`
      )
    ) {
      return;
    }
    setDocBatchPrintActive(true);
  };

  // 문서 보기 일괄 인쇄: 필터된 응답 DOM 마운트 후 printArea
  useEffect(() => {
    if (!docBatchPrintActive) return;
    const frame = requestAnimationFrame(() => {
      printArea(docBatchPrintRootRef.current, {
        onComplete: () => setDocBatchPrintActive(false),
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [docBatchPrintActive]);

  // 문서 보기 index를 필터 결과에 맞게 유지
  useEffect(() => {
    if (filteredRows.length === 0) {
      setDocIndex(0);
      return;
    }
    setDocIndex((prev) => Math.min(Math.max(0, prev), filteredRows.length - 1));
  }, [
    filteredRows.length,
    rows.length,
    sortConfig,
    docKeyword,
    textFilters,
    dateFilters,
  ]);

  // 폼 변경 시 문서 index 초기화
  useEffect(() => {
    setDocIndex(0);
    setEditingRowId(null);
    setDocEditData({});
    setPendingDocEditRowId(null);
    appliedInitialRowRef.current = null;
  }, [selectedFormId]);

  // 딥링크 row → 문서 보기. edit이면 문서 편집. 아니면 결재 보기 중일 때 목록 팝업만 연다.
  useEffect(() => {
    if (!initialRowId) return;
    const applyKey = `${initialRowId}:${initialEdit ? "1" : "0"}`;
    if (appliedInitialRowRef.current === applyKey) return;
    if (viewMode === "approval") {
      if (initialEdit) {
        // 문서 보기로 바꾸면 전체 행을 받은 뒤 아래에서 편집을 연다
        applyViewMode(selectedFormId, "doc");
        return;
      }
      // 결재 보기는 목록에 없어도 팝업이 그 문서를 직접 받는다
      appliedInitialRowRef.current = applyKey;
      setApprovalOpenRowId(String(initialRowId));
      return;
    }
    if (filteredRows.length === 0) return;
    const idx = filteredRows.findIndex(
      (r) => String(r._id) === String(initialRowId)
    );
    if (idx < 0) return;
    appliedInitialRowRef.current = applyKey;
    if (initialEdit) {
      applyViewMode(selectedFormId, "doc");
      setDocIndex(idx);
      setPendingDocEditRowId(String(initialRowId));
      onInitialEditConsumed?.();
      return;
    }
    setViewMode("doc");
    setDocIndex(idx);
  }, [initialRowId, initialEdit, filteredRows, viewMode, selectedFormId]);

  const currentDocRowId = filteredRows[docIndex]?._id ?? null;

  // 문서 보기에서 행·모드 전환 시 편집 모드 종료
  useEffect(() => {
    setEditingRowId(null);
    setDocEditData({});
  }, [currentDocRowId, viewMode]);

  const currentDocRow = filteredRows[docIndex] ?? null;

  const schoolRole = currentRegistration?.role || null;
  const myBoardRole = getMyAltBoardRole(board, currentUser, schoolRole);
  const mySheetRows = useMemo(() => {
    if (!currentUser?._id) return [];
    if (!needsFullRows) return myApprovalModeRows;
    return rows.filter(
      (row) => String(row._respondent) === String(currentUser._id)
    );
  }, [rows, currentUser?._id, needsFullRows, myApprovalModeRows]);
  const canReuseOnForm = useMemo(() => {
    if (!selectedForm || !onReuseDocument) return false;
    const mySubmitted = mySheetRows.filter((row) => !isDraftSheetRow(row));
    const myDrafts = mySheetRows.filter((row) => isDraftSheetRow(row));
    const now = new Date();
    const weekdayOn = isWeekdayScheduleEnabled(selectedForm);
    const openOccurrences = weekdayOn
      ? getOpenOccurrences(selectedForm, now)
      : [];
    const occurrenceOpen =
      !weekdayOn ||
      openOccurrences.some(
        (occ) => !hasSubmittedOccurrence(selectedForm, mySubmitted, occ)
      );
    return canReuseViewedDocument({
      isRespondent: isFormRespondent(
        selectedForm,
        currentUser,
        myBoardRole,
        schoolRole,
        board.school || board.schoolId
      ),
      isDraftForm: !!selectedForm.isDraft,
      directInput: !!selectedForm.settings?.directInputMode,
      periodOpen: isWithinFormPeriod(selectedForm, now),
      occurrenceOpen,
      allowMultipleResponses: !!selectedForm.settings?.allowMultipleResponses,
      mySubmittedCount: mySubmitted.length,
      myDraftCount: myDrafts.length,
      requiredTarget: getRequiredResponseCount(selectedForm),
    });
  }, [
    selectedForm,
    onReuseDocument,
    mySheetRows,
    currentUser,
    myBoardRole,
    schoolRole,
    board,
  ]);
  const canReuseCurrentDoc = canReuseOnForm && !!currentDocRow;

  const reuseSheetRow = (row: TAltSheetRow) => {
    if (!selectedForm || !onReuseDocument) return;
    const copied = copyRowDataForReuse(row.data, selectedForm.fields);
    const { data, dropped } = filterReusedPickPeople(copied, selectedForm.fields, {
      approvalCandidateIds: approvalCandidatesForForm(
        selectedForm,
        board,
        board.circulationCandidates ?? []
      )
        .map((user) => user.userId)
        .filter(Boolean),
      circulationCandidateIds: circulationCandidates
        .map((user) => user.userId)
        .filter(Boolean),
    });
    onReuseDocument(
      selectedForm._id,
      data,
      formatReusedDroppedNotice(dropped)
    );
  };

  const reuseCurrentDocument = () => {
    if (!currentDocRow) return;
    reuseSheetRow(currentDocRow);
  };

  const inAssessmentGradeMode =
    !!canManageSelected &&
    !!isAssessment &&
    !!selectedForm &&
    filteredRows.some((r) => !r.isDraft);

  useRegisterAlterSnapshot({
    enabled: !!selectedForm && !inAssessmentGradeMode,
    pageType: "sheet",
    label: selectedForm
      ? `${boardName ? `${boardName} · ` : ""}${selectedForm.title || "응답 기록"}`
      : "응답 기록",
    boardName,
    boardId: board?._id,
    formId: selectedForm?._id,
    getChatSnapshot: (opts) => {
      if (!selectedForm) return null;
      return buildSheetChatSnapshot({
        formTitle: selectedForm.title,
        viewMode,
        fields: visibleFields.map((f) => ({
          _id: f._id,
          label: f.label,
          type: f.type,
        })),
        rows: filteredRows,
        totalRowCount: rows.length,
        dataExpand: opts?.dataExpand,
      });
    },
  });

  useRegisterAlterAssessmentGrade({
    enabled: inAssessmentGradeMode,
    form: selectedForm,
    rows: filteredRows,
    currentRow: currentDocRow,
    gradeDraft,
    setGradeDraft,
    setRows,
    persistGrade: async (rowId, draft) => {
      const { row } = await AltSheetRowAPI.UAltSheetRowAssessment({
        params: { _id: rowId },
        data: {
          byField: draft.byField,
          final: draft.final,
        },
      });
      return row;
    },
    boardName,
  });

  // 문서 행 변경 시 채점 초안 동기화
  useEffect(() => {
    if (!currentDocRow || !isAssessment) {
      setGradeDraft({ byField: {}, final: {} });
      return;
    }
    const a = (currentDocRow.data?._assessment || {}) as TAssessmentData;
    const byField: TGradeDraft["byField"] = {};
    for (const [fid, g] of Object.entries(a.byField || {})) {
      const byRubric: Record<string, { levelId?: string; comment?: string }> =
        {};
      for (const [rid, rg] of Object.entries(g.byRubric || {})) {
        byRubric[rid] = {
          levelId: rg.levelId,
          comment: rg.comment,
        };
      }
      byField[fid] = {
        score: g.score,
        levelId: g.levelId,
        comment: g.comment,
        byRubric: Object.keys(byRubric).length ? byRubric : undefined,
      };
    }
    setGradeDraft({
      byField,
      final: {
        comment: a.final?.comment,
      },
    });
  }, [currentDocRowId, isAssessment, currentDocRow?.data?._assessment]);

  const saveAssessmentGrade = async (opts?: {
    finalize?: boolean;
    unfinalize?: boolean;
  }) => {
    if (!currentDocRow || !canManageSelected) return;
    setIsSavingGrade(true);
    try {
      const { row } = await AltSheetRowAPI.UAltSheetRowAssessment({
        params: { _id: currentDocRow._id },
        data: {
          byField: gradeDraft.byField,
          final: gradeDraft.final,
          finalize: opts?.finalize,
          unfinalize: opts?.unfinalize,
        },
      });
      setRows((prev) =>
        prev.map((r) => (r._id === row._id ? row : r))
      );
      if (opts?.finalize) {
        alert("평가가 확정되었습니다. 학생이 결과를 볼 수 있습니다.");
      } else if (opts?.unfinalize) {
        alert("확정이 취소되었습니다. 학생에게는 결과가 숨겨집니다.");
      } else {
        alert("채점이 저장되었습니다. (초안 — 학생에게 아직 공개되지 않습니다)");
      }
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSavingGrade(false);
    }
  };

  const assessmentStatusOf = (row: TAltSheetRow) => {
    const status = row.data?._assessment?.final?.status;
    if (status === "finalized") return "확정";
    if (row.data?._assessment) return "채점 대기";
    return "";
  };

  const handleSortFieldChange = (fieldId: string) => {
    if (!fieldId) {
      setSortConfig(null);
      return;
    }
    setSortConfig((prev) => ({
      fieldId,
      direction: prev?.fieldId === fieldId ? prev.direction : "asc",
    }));
  };

  const toggleSortDirection = () => {
    setSortConfig((prev) =>
      prev
        ? {
            fieldId: prev.fieldId,
            direction: prev.direction === "asc" ? "desc" : "asc",
          }
        : null
    );
  };

  /** 잘린 셀 전체 내용 미리보기 */
  const [cellPreview, setCellPreview] = useState<{
    text: string;
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const openCellPreview = (
    el: HTMLElement,
    text: string,
    force = false
  ) => {
    const trimmed = (text || "").trim();
    if (!trimmed) return;
    const overflowed =
      el.scrollWidth > el.clientWidth + 1 ||
      el.scrollHeight > el.clientHeight + 1;
    if (!force && !overflowed && trimmed.length < 40) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 260), 420);
    const left = Math.min(
      rect.left,
      Math.max(8, window.innerWidth - width - 8)
    );
    setCellPreview({
      text: trimmed,
      top: rect.bottom + 4,
      left,
      width,
    });
  };

  const handleCellClick = (
    rowId: string,
    field: TAltFormField,
    currentValue: string
  ) => {
    if (!canDeleteAnyRow) return;
    if (SHEET_NON_EDITABLE_FIELD_TYPES.has(field.type)) return;
    setEditingCell({ rowId, fieldId: field._id });
    // date는 표시용 포맷이 아니라 YYYY-MM-DD 원본을 편집
    setEditValue(currentValue || "");
  };

  const handleCellSave = async () => {
    if (!editingCell) return;
    try {
      await AltSheetRowAPI.UAltSheetRow({
        params: { _id: editingCell.rowId },
        data: { data: { [editingCell.fieldId]: editValue } },
      });
      setRows((prev) =>
        prev.map((r) =>
          r._id === editingCell.rowId
            ? {
                ...r,
                data: { ...r.data, [editingCell.fieldId]: editValue },
              }
            : r
        )
      );
    } catch (err) {
      ALERT_ERROR(err);
    }
    setEditingCell(null);
  };

  const handleCellKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleCellSave();
    } else if (e.key === "Escape") {
      setEditingCell(null);
    }
  };

  // 관리자 빈 행 추가 (Bulk API 사용 — 응답 중복 체크 우회)
  const handleAddRow = async () => {
    if (!selectedForm) return;
    try {
      const emptyData: Record<string, any> = {};
      for (const field of selectedForm.fields) {
        emptyData[field._id] = null;
      }
      const { rows: newRows } = await AltSheetRowAPI.CAltSheetRowsBulk({
        data: {
          form: selectedForm._id,
          rows: [
            {
              _respondent: currentUser?._id,
              _respondentId: currentUser?.userId,
              _respondentName: currentUser?.userName,
              data: emptyData,
            },
          ],
        },
      });
      if (newRows.length > 0) {
        setRows((prev) => [...prev, newRows[0]]);
      }
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  // 승인/반려/승인취소 처리
  const handleApproval = async (
    rowId: string,
    fieldId: string,
    status: "approved" | "rejected" | "cancelled",
    reasonOverride?: string
  ) => {
    const inflightKey = `${rowId}_${fieldId}`;
    if (approvalInflight.current.has(inflightKey)) return false;
    if (status === "cancelled") {
      const confirmed = window.confirm(
        "승인을 취소하면 결재가 방금 승인한 단계로 돌아갑니다."
      );
      if (!confirmed) return false;
    }
    const reason =
      status === "cancelled"
        ? ""
        : (reasonOverride ?? approvalReason[`${rowId}_${fieldId}`] ?? "");
    approvalInflight.current.add(inflightKey);
    try {
      const { row } = await AltSheetRowAPI.UAltSheetRow({
        params: { _id: rowId },
        data: {
          data: {
            [fieldId]: {
              status,
              reason,
            },
          },
        },
      });
      setRows((prev) =>
        prev.map((r) => (r._id === rowId ? { ...r, data: row.data } : r))
      );
      return true;
    } catch (err) {
      ALERT_ERROR(err);
      return false;
    } finally {
      approvalInflight.current.delete(inflightKey);
    }
  };

  const handleBulkApproval = async (
    items: { rowId: string; fieldId: string }[],
    status: "approved" | "rejected",
    reason: string
  ) => {
    try {
      const { succeeded, failed } =
        await AltSheetRowAPI.UAltSheetRowsBulkApprove({
          data: {
            form: selectedFormId,
            items,
            status,
            reason,
          },
        });
      if (succeeded.length > 0) {
        const byId = new Map(
          succeeded.map((entry) => [String(entry.rowId), entry.row])
        );
        setRows((prev) =>
          prev.map((r) => {
            const next = byId.get(String(r._id));
            return next ? { ...r, data: next.data } : r;
          })
        );
      }
      return { succeeded, failed };
    } catch (err) {
      ALERT_ERROR(err);
      return { succeeded: [], failed: [] };
    }
  };

  // 행 삭제 확인 요청
  const requestDeleteRow = (row: TAltSheetRow) => {
    setDeleteTargetRow(row);
  };

  // 행 삭제 실행
  const handleDeleteConfirm = async () => {
    if (!deleteTargetRow || isDeletingRow) return;
    const rowId = deleteTargetRow._id;
    setIsDeletingRow(true);
    try {
      await AltSheetRowAPI.DAltSheetRow({ params: { _id: rowId } });
      setRows((prev) => prev.filter((r) => r._id !== rowId));
      if (editingRowId === rowId) {
        setEditingRowId(null);
        setDocEditData({});
      }
      setDeleteTargetRow(null);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsDeletingRow(false);
    }
  };

  // CSV 다운로드 (BOM 포함으로 한글 Excel 호환)
  const handleCsvDownload = () => {
    if (!selectedForm || filteredRows.length === 0) return;

    const headers = ["#", "응답자"];
    for (const field of visibleFields) headers.push(field.label);
    if (isQuiz) { headers.push("점수"); headers.push("총점"); }
    if (isAssessment) { headers.push("평가상태"); }
    headers.push("제출일");

    const escapeCsv = (val: string) => {
      if (val.includes(",") || val.includes('"') || val.includes("\n")) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };

    const lines = [headers.map(escapeCsv).join(",")];
    for (let i = 0; i < filteredRows.length; i++) {
      const row = filteredRows[i];
      const cells: string[] = [
        String(i + 1),
        row._respondentName
          ? `${row._respondentName}(${row._respondentId || ""})`
          : "",
      ];
      for (const field of visibleFields) {
        // 메일머지/재가져오기용: 날짜·복수는 원본 값으로보냄 (화면용 포맷 금지)
        cells.push(exportCellValue(row.data[field._id], field));
      }
      if (isQuiz) {
        cells.push(row.data?._quiz_score != null ? String(row.data._quiz_score) : "");
        cells.push(row.data?._quiz_total != null ? String(row.data._quiz_total) : "");
      }
      if (isAssessment) {
        cells.push(assessmentStatusOf(row));
      }
      cells.push(
        row._submittedAt
          ? new Date(row._submittedAt).toLocaleString("ko-KR", {
              year: "numeric", month: "2-digit", day: "2-digit",
              weekday: "short", hour: "2-digit", minute: "2-digit",
            })
          : ""
      );
      lines.push(cells.map(escapeCsv).join(","));
    }

    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selectedForm.title}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // CSV 업로드
  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedForm) return;
    e.target.value = "";

    const reader = new FileReader();
    reader.onload = async (ev) => {
      const text = ev.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        alert("CSV 파일에 데이터가 없습니다.");
        return;
      }

      // 헤더 파싱
      const headers = parseCsvLine(lines[0]);
      const dataRows: Record<string, any>[] = [];
      for (let i = 1; i < lines.length; i++) {
        const values = parseCsvLine(lines[i]);
        const obj: Record<string, any> = {};
        for (let j = 0; j < headers.length; j++) {
          const header = headers[j].trim();
          if (header && header !== "#" && header !== "응답자" && header !== "제출일") {
            obj[header] = values[j]?.trim() ?? "";
          }
        }
        if (Object.keys(obj).length > 0) {
          dataRows.push(obj);
        }
      }

      if (dataRows.length === 0) {
        alert("가져올 데이터가 없습니다.");
        return;
      }

      try {
        const { rows: newRows, created } =
          await AltSheetRowAPI.CAltSheetRowImportCsv({
            data: { form: selectedForm._id, rows: dataRows },
          });
        setRows((prev) => [...prev, ...newRows]);
        alert(`${created}개 행을 가져왔습니다.`);
      } catch (err) {
        ALERT_ERROR(err);
      }
    };
    reader.readAsText(file, "utf-8");
  };

  // CSV 라인 파싱 (쌍따옴표 처리)
  const parseCsvLine = (line: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < line.length && line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          current += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          result.push(current);
          current = "";
        } else {
          current += ch;
        }
      }
    }
    result.push(current);
    return result;
  };

  // 승인 필드인지 + 현재 사용자가 승인자인지 판별
  const isApproverForField = (row: TAltSheetRow, field: TAltFormField) => {
    if (field.type !== "approval") return false;
    return isCurrentApprover(
      row.data[field._id],
      currentUser?.userId,
      field
    );
  };

  const isCurrentRowApprover = (row: TAltSheetRow) =>
    (selectedForm?.fields || []).some((f) => isApproverForField(row, f));

  const canEditPickCirculation = (row: TAltSheetRow, field: TAltFormField) =>
    field.type === "circulation" &&
    getCirculationConfig(field).mode === "pick" &&
    (canDeleteAnyRow || isCurrentRowApprover(row));

  const canEditSubmittedFile = (row: TAltSheetRow, field: TAltFormField) =>
    field.type === "file" &&
    (canDeleteAnyRow ||
      (isCurrentRowApprover(row) && field.permission === "respondent"));

  // 승인 필드 셀 렌더링
  const renderApprovalCell = (row: TAltSheetRow, field: TAltFormField) => {
    const approvalData = normalizeApprovalValue(row.data[field._id], field);
    if (!approvalData) return "-";

    const status = approvalData.overallStatus || "pending";
    const isApprover = isApproverForField(row, field);
    const statusClass =
      status === "approved"
        ? style.badgeApproved
        : status === "rejected"
          ? style.badgeRejected
          : style.badgePending;
    const current = approvalData.steps[approvalData.currentStep];

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
          {approvalData.steps.map((s, i) => (
            <span
              key={i}
              className={`${style.approvalBadge} ${
                s.status === "approved"
                  ? style.badgeApproved
                  : s.status === "rejected"
                    ? style.badgeRejected
                    : s.status === "pending"
                      ? style.badgePending
                      : style.badgeClosed
              }`}
              style={{ fontSize: "10px", padding: "1px 5px" }}
            >
              {s.label}
              {s.approver ? `·${s.approver.userName}` : ""}
            </span>
          ))}
        </div>
        <span
          className={`${style.approvalBadge} ${statusClass}`}
          style={{ fontSize: "11px", padding: "1px 6px" }}
        >
          {status === "approved"
            ? "최종 승인"
            : status === "rejected"
              ? "반려"
              : current
                ? `${current.label} 대기`
                : "대기"}
        </span>
        {canCancelLastApproval(
          row.data[field._id],
          currentUser?.userId,
          field
        ) && (
          <div className={`${style.noPrint} ${NO_PRINT_CLASS}`}>
            <button
              type="button"
              className={style.approvalActionBtn}
              style={{
                color: "var(--status-warning)",
                background: "var(--status-warning-bg)",
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleApproval(row._id, field._id, "cancelled");
              }}
            >
              승인취소
            </button>
          </div>
        )}
        {isApprover && status === "pending" && (
          <div
            className={`${style.noPrint} ${NO_PRINT_CLASS}`}
            style={{ display: "flex", gap: "4px", flexDirection: "column" }}
          >
            <input
              className={style.cellInput}
              placeholder="사유 (선택)"
              value={approvalReason[`${row._id}_${field._id}`] || ""}
              onChange={(e) =>
                setApprovalReason((p) => ({
                  ...p,
                  [`${row._id}_${field._id}`]: e.target.value,
                }))
              }
              onClick={(e) => e.stopPropagation()}
              style={{ fontSize: "11px", minWidth: "60px" }}
            />
            <div style={{ display: "flex", gap: "2px" }}>
              <button
                className={style.approvalActionBtn}
                style={{
                  color: "var(--status-success)",
                  background: "var(--status-success-bg)",
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleApproval(row._id, field._id, "approved");
                }}
              >
                승인
              </button>
              <button
                className={style.approvalActionBtn}
                style={{
                  color: "var(--status-error)",
                  background: "var(--status-error-bg)",
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleApproval(row._id, field._id, "rejected");
                }}
              >
                반려
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // 문서 뷰: 행 수정 가능 여부 (관리자 · 현재 단계 승인자 · 잠금 전 본인 재제출)
  const canEditRowDoc = (row: TAltSheetRow) => {
    if (canDeleteAnyRow) return true;
    if ((selectedForm?.fields || []).some((f) => isApproverForField(row, f))) {
      return true;
    }
    if (isApprovalLocked(row, selectedForm?.fields)) return false;
    return (
      row._respondent === currentUser?._id &&
      !!selectedForm?.settings?.allowResubmit
    );
  };

  const canDeleteRowDoc = (row: TAltSheetRow) => {
    if (canDeleteAnyRow) return true;
    if (isApprovalLocked(row, selectedForm?.fields)) return false;
    return (
      row._respondent === currentUser?._id &&
      !!selectedForm?.settings?.allowResubmit
    );
  };

  // 문서 뷰: 편집 시작
  const handleDocEditStart = (row: TAltSheetRow) => {
    setEditingRowId(row._id);
    setDocEditData({ ...row.data });
  };

  /** 결재 팝업 「수정」: 문서 보기로 바꾸고, 전체 행을 받은 뒤 그 문서에서 편집을 연다 */
  const openRowInDocEdit = (row: TAltSheetRow) => {
    applyViewMode(selectedFormId, "doc");
    setPendingDocEditRowId(String(row._id));
  };

  useEffect(() => {
    if (!pendingDocEditRowId || viewMode !== "doc" || isLoading) return;
    const idx = filteredRows.findIndex(
      (r) => String(r._id) === String(pendingDocEditRowId)
    );
    if (idx < 0) {
      // 검색·필터에 걸려 문서 보기 목록에 없으면 편집을 열지 않는다
      if (rows.length > 0) setPendingDocEditRowId(null);
      return;
    }
    setDocIndex(idx);
  }, [pendingDocEditRowId, viewMode, isLoading, filteredRows, rows.length]);

  useEffect(() => {
    if (!pendingDocEditRowId || viewMode !== "doc") return;
    if (String(currentDocRowId) !== String(pendingDocEditRowId)) return;
    const row = filteredRows.find(
      (r) => String(r._id) === String(pendingDocEditRowId)
    );
    setPendingDocEditRowId(null);
    if (row && canEditRowDoc(row)) {
      handleDocEditStart(row);
    }
  }, [pendingDocEditRowId, viewMode, currentDocRowId, filteredRows]);

  // 문서 뷰: 저장
  const handleDocEditSave = async () => {
    if (!editingRowId) return;
    try {
      const editingRow = rows.find((r) => r._id === editingRowId);
      const editableData: Record<string, any> = {};
      for (const field of allVisibleFields) {
        const savePickCirculation =
          !!editingRow && canEditPickCirculation(editingRow, field);
        const saveSubmittedFile =
          !!editingRow && canEditSubmittedFile(editingRow, field);
        if (SHEET_NON_EDITABLE_FIELD_TYPES.has(field.type)) {
          if (savePickCirculation || saveSubmittedFile) {
            editableData[field._id] = Array.isArray(docEditData[field._id])
              ? docEditData[field._id]
              : [];
          }
          continue;
        }
        if (!canDeleteAnyRow && field.permission === "owner") continue;
        editableData[field._id] = docEditData[field._id];
      }
      await AltSheetRowAPI.UAltSheetRow({
        params: { _id: editingRowId },
        data: { data: editableData },
      });
      setRows((prev) =>
        prev.map((r) =>
          r._id === editingRowId
            ? { ...r, data: { ...r.data, ...editableData } }
            : r
        )
      );
      setEditingRowId(null);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  // 문서 뷰: 필드 값 렌더링
  const renderDocFieldValue = (
    row: TAltSheetRow,
    field: TAltFormField,
    isEditing: boolean
  ) => {
    const value = isEditing ? docEditData[field._id] : row.data[field._id];
    const canEditPickCirc = canEditPickCirculation(row, field);
    const canEditFile = canEditSubmittedFile(row, field);
    const canEditField =
      isEditing &&
      (canEditPickCirc ||
        canEditFile ||
        (!SHEET_NON_EDITABLE_FIELD_TYPES.has(field.type) &&
          (canDeleteAnyRow || field.permission === "respondent")));

    // 편집 모드: 입력 필드 렌더링
    if (canEditField) {
      if (canEditPickCirc) {
        const selected = Array.isArray(value) ? value : [];
        return (
          <ApprovalCirculationPicker
            selected={selected}
            candidates={circulationCandidates}
            onChange={(users) =>
              setDocEditData((p) => ({ ...p, [field._id]: users }))
            }
          />
        );
      }
      if (canEditFile) {
        const items = Array.isArray(value) ? value : [];
        return (
          <FormFileAnswerList
            items={items}
            onPreview={setPreviewFile}
            onChange={(next) =>
              setDocEditData((p) => ({ ...p, [field._id]: next }))
            }
          />
        );
      }
      switch (field.type) {
        case "textarea":
          return (
            <textarea
              className={style.docViewTextarea}
              value={value ?? ""}
              onChange={(e) =>
                setDocEditData((p) => ({ ...p, [field._id]: e.target.value }))
              }
              rows={4}
            />
          );
        case "docResponse":
          return (
            <div className={style.docResponseField}>
              <MarkdownEditor
                value={value ?? ""}
                onChange={(md) =>
                  setDocEditData((p) => ({ ...p, [field._id]: md }))
                }
                placeholder="응답 문서를 편집하세요."
                minHeight="200px"
                onImageUpload={handleEditorImageUpload}
              />
            </div>
          );
        case "number":
          return (
            <input
              className={style.docViewInput}
              type="number"
              value={value ?? ""}
              onChange={(e) =>
                setDocEditData((p) => ({ ...p, [field._id]: e.target.value }))
              }
            />
          );
        case "date":
          return (
            <input
              className={style.docViewInput}
              type="date"
              value={value ?? ""}
              onChange={(e) =>
                setDocEditData((p) => ({ ...p, [field._id]: e.target.value }))
              }
            />
          );
        case "time":
          return (
            <input
              className={style.docViewInput}
              type="time"
              value={value ?? ""}
              onChange={(e) =>
                setDocEditData((p) => ({ ...p, [field._id]: e.target.value }))
              }
            />
          );
        case "select":
        case "radio":
          return (
            <select
              className={style.docViewInput}
              value={value ?? ""}
              onChange={(e) =>
                setDocEditData((p) => ({ ...p, [field._id]: e.target.value }))
              }
            >
              <option value="">선택하세요</option>
              {field.options?.map((opt, i) => (
                <option key={i} value={opt}>{opt}</option>
              ))}
            </select>
          );
        default: // text
          return (
            <input
              className={style.docViewInput}
              value={value ?? ""}
              onChange={(e) =>
                setDocEditData((p) => ({ ...p, [field._id]: e.target.value }))
              }
            />
          );
      }
    }

    // 읽기 전용 렌더링
    if (value === null || value === undefined || value === "") {
      return <span style={{ color: "var(--text-color-2)", fontStyle: "italic" }}>—</span>;
    }

    if (field.type === "textarea") {
      const text = formatReadableValue(value);
      return (
        <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: 1.6 }}>
          {text}
        </div>
      );
    }

    if (field.type === "aiChat") {
      return (
        <FormAiChatField
          form={selectedForm}
          formId={selectedForm?._id || ""}
          field={field}
          value={value}
          rowId={undefined}
          disabled
          assessmentMode={!!selectedForm?.settings?.assessmentMode}
        />
      );
    }

    if (field.type === "docResponse") {
      return (
        <div className={style.contentFieldBody}>
          <MarkdownWysiwygView content={formatReadableValue(value)} />
        </div>
      );
    }

    if (field.type === "file" && Array.isArray(value)) {
      return (
        <FormFileAnswerList items={value} onPreview={setPreviewFile} />
      );
    }

    if (field.type === "signature" || field.type === "drawing") {
      return <FormImageAnswerView mode={field.type} value={value} />;
    }

    if (field.type === "location") {
      return <FormLocationAnswerView value={value} />;
    }

    if (field.type === "link" && typeof value === "object" && value?.url) {
      return (
        <a
          href={value.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "flex",
            gap: "10px",
            textDecoration: "none",
            color: "inherit",
            padding: "8px",
            border: "1px solid var(--border-color)",
            borderRadius: "8px",
            background: "var(--bg-color-2)",
          }}
        >
          {value.ogImage && (
            <img
              src={value.ogImage}
              alt=""
              style={{
                width: "60px",
                height: "60px",
                objectFit: "cover",
                borderRadius: "4px",
                flexShrink: 0,
              }}
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          )}
          <div style={{ minWidth: 0 }}>
            <div style={{ color: "var(--accent-1)", fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {value.title || value.ogTitle || value.url}
            </div>
            {value.ogDescription && (
              <div
                style={{
                  fontSize: "12px",
                  color: "var(--text-color-2)",
                  marginTop: "2px",
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {value.ogDescription}
              </div>
            )}
            <div style={{ fontSize: "11px", color: "var(--text-color-3)", marginTop: "2px" }}>
              {(() => {
                try { return new URL(value.url).hostname; } catch { return value.url; }
              })()}
            </div>
          </div>
        </a>
      );
    }

    if (field.type === "rating") {
      const max = field.validation?.maxStars || 5;
      const n = Math.max(0, Math.min(max, Number(value) || 0));
      return (
        <span className={style.ratingReadonly} aria-label={`${n} / ${max}점`}>
          <span className={style.ratingStarActive} aria-hidden>
            {"★".repeat(n)}
          </span>
          <span className={style.ratingReadonlyEmpty} aria-hidden>
            {"★".repeat(max - n)}
          </span>
          <span className={style.ratingValue}>
            {n} / {max}
          </span>
        </span>
      );
    }

    return formatCellValue(value, field);
  };

  // 응답자: shareResponses(전체 공유) 또는 showOwnResponse(본인 기록) 켜진 양식
  const availableForms = useMemo(
    () =>
      forms.filter(
        (f) =>
          formAllowsAllRows(f) ||
          f.settings.shareResponses ||
          f.settings.showOwnResponse
      ),
    [forms, canManage, canViewAllRowsForForm]
  );

  const keywordForms = useMemo(
    () =>
      availableForms.filter((f) => formMatchesKeyword(f, recordsKeyword)),
    [availableForms, recordsKeyword]
  );

  const filteredForms = useMemo(() => {
    if (!recordsFilter) return keywordForms;
    return keywordForms.filter((f) =>
      formMatchesRecordsFilter(f, recordsFilter)
    );
  }, [keywordForms, recordsFilter]);

  const recordsCounts: TRecordsViewCounts = useMemo(() => {
    const counts = {
      shared: 0,
      quiz: 0,
      assessment: 0,
      approval: 0,
      direct: 0,
    };
    for (const f of keywordForms) {
      if (formMatchesRecordsFilter(f, "shared")) counts.shared += 1;
      if (formMatchesRecordsFilter(f, "quiz")) counts.quiz += 1;
      if (formMatchesRecordsFilter(f, "assessment")) counts.assessment += 1;
      if (formMatchesRecordsFilter(f, "approval")) counts.approval += 1;
      if (formMatchesRecordsFilter(f, "direct")) counts.direct += 1;
    }
    return counts;
  }, [keywordForms]);

  const sharedCount = filteredForms.filter(
    (f) => f.settings.shareResponses
  ).length;
  const responseSum = filteredForms.reduce(
    (sum, f) => sum + (f.responseCount ?? 0),
    0
  );
  const hasRecordsFilters = !!recordsKeyword.trim() || !!recordsFilter;
  const clearRecordsFilters = () => {
    setRecordsKeyword("");
    setRecordsFilter("");
  };

  if (availableForms.length === 0) {
    return (
      <div className={style.formList}>
        <section className={style.formSectionPanel}>
          <div className={style.formSectionHeaderStatic}>
            <div className={style.formSectionHeaderMain}>
              <h3 className={style.formSectionTitle}>기록</h3>
              <span className={style.formSectionCount}>0</span>
            </div>
          </div>
          <div className={style.formSectionBody}>
            <div className={style.emptyState}>
              {canManage
                ? "양식을 먼저 생성해주세요."
                : "공개된 기록이 없습니다."}
            </div>
          </div>
        </section>
      </div>
    );
  }

  // 시트 목록 (양식 미선택 시)
  if (!selectedFormId) {
    return (
      <div className={style.formList}>
        <section className={style.formSectionPanel}>
          <div
            className={`${style.formSectionHeaderStatic} ${style.noPrint} ${NO_PRINT_CLASS}`}
          >
            <div className={style.formSectionHeaderMain}>
              <h3 className={style.formSectionTitle}>기록</h3>
              <span className={style.formSectionCount}>
                {filteredForms.length}
              </span>
            </div>
            <div className={style.formSectionStats}>
              {sharedCount > 0 && (
                <span>
                  공유 <strong>{sharedCount}</strong>
                </span>
              )}
              <span>
                총 응답 <strong>{responseSum}</strong>
              </span>
              <button
                type="button"
                className={style.formCardIconBtn}
                title="인쇄"
                aria-label="인쇄"
                onClick={handleSheetPrint}
              >
                <Svg type="print" width="18px" height="18px" />
              </button>
            </div>
            <div className={style.formListToolbar}>
              <FilterCollapseToggle
                open={recordsFilterOpen}
                onToggle={toggleRecordsFilter}
                className={style.formCardIconBtn}
                activeClassName={style.formCardIconBtnActive}
                iconSize="20px"
              />
            </div>
          </div>
          <div ref={listPrintRootRef} className={style.formSectionBody}>
            <div className={`${style.noPrint} ${NO_PRINT_CLASS}`}>
              <RecordsListFilterBar
                keyword={recordsKeyword}
                onKeywordChange={setRecordsKeyword}
                viewFilter={recordsFilter}
                onViewFilterChange={setRecordsFilter}
                counts={recordsCounts}
                onClear={clearRecordsFilters}
                open={recordsFilterOpen}
              />
            </div>
            <div className={style.printTitle}>기록</div>
            {filteredForms.length === 0 ? (
              <div className={style.emptyState}>
                {hasRecordsFilters
                  ? "조건에 맞는 기록이 없습니다."
                  : "기록이 없습니다."}
              </div>
            ) : (
              <div className={style.formCardList}>
                {filteredForms.map((form) => {
                  const canTimetable = formSupportsTimetable(form);
                  const canAiChatView = formSupportsAiChatView(
                    form,
                    formAllowsAllRows(form)
                  );
                  return (
                  <div
                    key={form._id}
                    className={style.formCard}
                    title="기록 열기"
                    onClick={() => openForm(form._id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openForm(form._id);
                      }
                    }}
                  >
                    <div className={style.formCardMain}>
                      <div
                        className={`${style.formCardLeadIcon} ${
                          form.settings.shareResponses
                            ? style.formCardLeadIconInfo
                            : ""
                        }`}
                        aria-hidden
                      >
                        <Svg type="table" width="20px" height="20px" />
                      </div>
                      <div className={style.formCardLeft}>
                        <div className={style.formCardTitle}>{form.title}</div>
                        <div className={style.formCardMeta}>
                          <span>
                            {
                              form.fields.filter((f) => f.type !== "content")
                                .length
                            }
                            개 항목
                          </span>
                          {(form.responseCount ?? 0) > 0 && (
                            <span className={style.responseCount}>
                              {form.settings.allowMultipleResponses
                                ? `응답 ${form.responseCount}건`
                                : `제출 ${form.responseCount}명`}
                            </span>
                          )}
                          {form.settings.shareResponses && (
                            <span
                              className={style.formCardBadge}
                              style={{
                                background: "var(--status-info-bg)",
                                color: "var(--status-info)",
                              }}
                            >
                              공유
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`${style.formCardRight} ${style.noPrint} ${NO_PRINT_CLASS}`}
                    >
                      <button
                        type="button"
                        className={style.formCardIconBtn}
                        title="테이블 보기"
                        aria-label={
                          (form.unreadResponseCount ?? 0) > 0
                            ? `테이블 보기, 미확인 응답 ${form.unreadResponseCount}건`
                            : "테이블 보기"
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          openForm(form._id, "table");
                        }}
                      >
                        <Svg type="table" width="20px" height="20px" />
                        {formAllowsAllRows(form) && (form.unreadResponseCount ?? 0) > 0 && (
                          <span className={style.formCardIconUnreadBadge}>
                            {(form.unreadResponseCount ?? 0) > 99
                              ? "99+"
                              : form.unreadResponseCount}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        className={style.formCardIconBtn}
                        title="문서 보기"
                        aria-label="문서 보기"
                        onClick={(e) => {
                          e.stopPropagation();
                          openForm(form._id, "doc");
                        }}
                      >
                        <Svg type="article" width="20px" height="20px" />
                      </button>
                      {canTimetable && (
                        <button
                          type="button"
                          className={style.formCardIconBtn}
                          title="시간표 보기"
                          aria-label="시간표 보기"
                          onClick={(e) => {
                            e.stopPropagation();
                            openForm(form._id, "timetable");
                          }}
                        >
                          <Svg type="calender" width="20px" height="20px" />
                        </button>
                      )}
                      {canAiChatView && (
                        <button
                          type="button"
                          className={style.formCardIconBtn}
                          title="AI 대화 보기"
                          aria-label="AI 대화 보기"
                          onClick={(e) => {
                            e.stopPropagation();
                            openForm(form._id, "aiChat");
                          }}
                        >
                          <Svg type="chat" width="20px" height="20px" />
                        </button>
                      )}
                      {onCopySheetLink && (
                        <button
                          type="button"
                          className={style.formCardIconBtn}
                          title="링크 복사"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCopySheetLink(form._id);
                          }}
                        >
                          <Svg type="link" width="20px" height="20px" />
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    );
  }

  const approvalSubmissionSummary = (stats: TApprovalListStats) => {
    const userLabel = `${stats.respondentCount}명 제출`;
    const filtered =
      stats.rowCount !== stats.totalRowCount
        ? ` (전체 ${stats.totalRespondentCount}명)`
        : "";
    const rowExtra =
      stats.rowCount !== stats.respondentCount
        ? ` · ${stats.rowCount}개 응답`
        : "";
    return userLabel + filtered + rowExtra;
  };

  const submissionSummary = !needsFullRows
    ? approvalStats
      ? approvalSubmissionSummary(approvalStats)
      : "로딩 중..."
    : isLoading
    ? "로딩 중..."
    : (() => {
        const uniqueUsers = new Set(
          filteredRows.map((r) => r._respondent).filter(Boolean)
        ).size;
        const totalUniqueUsers = new Set(
          rows.map((r) => r._respondent).filter(Boolean)
        ).size;
        const userLabel = `${uniqueUsers}명 제출`;
        const filtered =
          filteredRows.length !== rows.length
            ? ` (전체 ${totalUniqueUsers}명)`
            : "";
        const rowExtra =
          filteredRows.length !== uniqueUsers
            ? ` · ${filteredRows.length}개 응답`
            : "";
        return userLabel + filtered + rowExtra;
      })();

  return (
    <div className={style.sheetContainer}>
      {/* 헤더: 양식 관리와 동일한 서식 */}
      <div className={style.sheetHeader}>
        <div className={style.builderHeaderLeft}>
          <button
            type="button"
            className={`${style.backBtn} ${style.noPrint} ${NO_PRINT_CLASS}`}
            title="목록"
            onClick={() => {
              setSelectedFormId("");
              setRows([]);
              setHiddenColumns(new Set());
              setSortConfig(null);
              setDocKeyword("");
              setTextFilters({});
              setDateFilters({});
              onFormDeselect?.();
            }}
          >
            <Svg type="chevronLeft" width="20px" height="20px" />
          </button>
          <div className={style.sheetHeaderTitleWrap}>
            <span className={style.sheetHeaderTitle}>
              {selectedForm?.title || "기록"}
            </span>
            <span className={style.sheetCount}>{submissionSummary}</span>
          </div>
        </div>
        <div
          className={`${style.builderHeaderActions} ${style.noPrint} ${NO_PRINT_CLASS}`}
        >
          {viewMode !== "aiChat" && (
            <FilterCollapseToggle
              open={sheetFilterOpen}
              onToggle={toggleSheetFilter}
              className={style.formCardIconBtn}
              activeClassName={style.formCardIconBtnActive}
              iconSize="20px"
            />
          )}
          <div className={style.sheetMenuWrap} ref={viewModeMenu.RefObject}>
            <button
              type="button"
              className={`${style.formCardIconBtn} ${
                viewModeMenu.active ? style.formCardIconBtnActive : ""
              }`}
              title="보기 모드"
              aria-label="보기 모드"
              aria-expanded={viewModeMenu.active}
              aria-haspopup="menu"
              onClick={() => {
                moreMenu.setActive(false);
                viewModeMenu.setActive(!viewModeMenu.active);
              }}
            >
              <Svg
                type={
                  viewMode === "table"
                    ? "table"
                    : viewMode === "timetable"
                      ? "calender"
                      : viewMode === "summary"
                        ? "analyze"
                        : viewMode === "aiChat"
                          ? "chat"
                          : viewMode === "approval"
                            ? "list_check"
                            : "article"
                }
                width="20px"
                height="20px"
              />
            </button>
            {viewModeMenu.active && (
              <div className={style.formActionMenu} role="menu">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={viewMode === "doc"}
                  className={`${style.formActionItem} ${
                    viewMode === "doc" ? style.formActionItemActive : ""
                  }`}
                  onClick={() => {
                    applyViewMode(selectedFormId, "doc");
                    viewModeMenu.setActive(false);
                  }}
                >
                  <Svg type="article" width="16px" height="16px" />
                  문서 보기
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={viewMode === "table"}
                  className={`${style.formActionItem} ${
                    viewMode === "table" ? style.formActionItemActive : ""
                  }`}
                  onClick={() => {
                    applyViewMode(selectedFormId, "table");
                    viewModeMenu.setActive(false);
                  }}
                >
                  <Svg type="table" width="16px" height="16px" />
                  테이블 보기
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={viewMode === "summary"}
                  className={`${style.formActionItem} ${
                    viewMode === "summary" ? style.formActionItemActive : ""
                  }`}
                  onClick={() => {
                    applyViewMode(selectedFormId, "summary");
                    viewModeMenu.setActive(false);
                  }}
                >
                  <Svg type="analyze" width="16px" height="16px" />
                  요약 보기
                </button>
                {supportsApproval && (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={viewMode === "approval"}
                    className={`${style.formActionItem} ${
                      viewMode === "approval"
                        ? style.formActionItemActive
                        : ""
                    }`}
                    onClick={() => {
                      applyViewMode(selectedFormId, "approval");
                      viewModeMenu.setActive(false);
                    }}
                  >
                    <Svg type="list_check" width="16px" height="16px" />
                    결재 보기
                  </button>
                )}
                {supportsTimetable && (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={viewMode === "timetable"}
                    className={`${style.formActionItem} ${
                      viewMode === "timetable"
                        ? style.formActionItemActive
                        : ""
                    }`}
                    onClick={() => {
                      applyViewMode(selectedFormId, "timetable");
                      viewModeMenu.setActive(false);
                    }}
                  >
                    <Svg type="calender" width="16px" height="16px" />
                    시간표 보기
                  </button>
                )}
                {supportsAiChatView && (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={viewMode === "aiChat"}
                    className={`${style.formActionItem} ${
                      viewMode === "aiChat" ? style.formActionItemActive : ""
                    }`}
                    onClick={() => {
                      applyViewMode(selectedFormId, "aiChat");
                      viewModeMenu.setActive(false);
                    }}
                  >
                    <Svg type="chat" width="16px" height="16px" />
                    AI 대화 보기
                  </button>
                )}
              </div>
            )}
          </div>

          {viewMode === "approval" ? (
            <button
              type="button"
              className={style.formCardIconBtn}
              title="일괄 인쇄"
              aria-label="일괄 인쇄"
              onClick={() => {
                viewModeMenu.setActive(false);
                handleDocBatchPrint();
              }}
            >
              <Svg type="printBatch" width="18px" height="18px" />
            </button>
          ) : (
            <button
              type="button"
              className={style.formCardIconBtn}
              title="인쇄"
              aria-label="인쇄"
              onClick={() => {
                viewModeMenu.setActive(false);
                moreMenu.setActive(false);
                handleSheetPrint();
              }}
            >
              <Svg type="print" width="18px" height="18px" />
            </button>
          )}

          {viewMode !== "approval" && (
          <div className={style.sheetMenuWrap} ref={moreMenu.RefObject}>
            <button
              type="button"
              className={`${style.formCardIconBtn} ${
                moreMenu.active ? style.formCardIconBtnActive : ""
              }`}
              title="더보기"
              aria-label="더보기"
              aria-expanded={moreMenu.active}
              aria-haspopup="menu"
              onClick={() => {
                viewModeMenu.setActive(false);
                moreMenu.setActive(!moreMenu.active);
              }}
            >
              <Svg type="verticalDots" width="18px" height="18px" />
            </button>
            {moreMenu.active && (
              <div className={style.formActionMenu} role="menu">
                {viewMode === "doc" && (
                  <button
                    type="button"
                    role="menuitem"
                    className={style.formActionItem}
                    onClick={() => {
                      handleDocBatchPrint();
                      moreMenu.setActive(false);
                    }}
                  >
                    <Svg type="printBatch" width="16px" height="16px" />
                    일괄 인쇄
                  </button>
                )}
                {onCopySheetLink && (
                  <button
                    type="button"
                    role="menuitem"
                    className={style.formActionItem}
                    onClick={() => {
                      onCopySheetLink(selectedFormId);
                      moreMenu.setActive(false);
                    }}
                  >
                    <Svg type="link" width="16px" height="16px" />
                    링크 복사
                  </button>
                )}
                {canManageSelected &&
                  viewMode !== "timetable" &&
                  viewMode !== "aiChat" && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      className={style.formActionItem}
                      onClick={() => {
                        handleAddRow();
                        moreMenu.setActive(false);
                      }}
                    >
                      <Svg type="plus" width="16px" height="16px" />
                      행 추가
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={style.formActionItem}
                      onClick={() => {
                        handleCsvDownload();
                        moreMenu.setActive(false);
                      }}
                    >
                      <Svg type="download" width="16px" height="16px" />
                      CSV 다운로드
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={style.formActionItem}
                      onClick={() => {
                        csvFileRef.current?.click();
                        moreMenu.setActive(false);
                      }}
                    >
                      <Svg type="upload" width="16px" height="16px" />
                      CSV 업로드
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          )}
          <input
            ref={csvFileRef}
            type="file"
            accept=".csv"
            style={{ display: "none" }}
            onChange={handleCsvUpload}
          />
        </div>
      </div>

      {/* 공통 검색·표시 항목·정렬 (행 기반 보기) */}
      {viewMode !== "aiChat" && (
      <div
        className={`${style.sheetFilterToolbar} ${style.noPrint} ${NO_PRINT_CLASS}`}
      >
        <SheetDetailFilterBar
          keyword={docKeyword}
          onKeywordChange={setDocKeyword}
          keywordPlaceholder={docKeywordPlaceholder}
          filterFields={sheetFilterFields}
          textFilters={textFilters}
          onTextFilterChange={(key, value) =>
            setTextFilters((prev) => ({ ...prev, [key]: value }))
          }
          dateFilters={dateFilters}
          onDateFilterChange={(key, range) =>
            setDateFilters((prev) => ({ ...prev, [key]: range }))
          }
          onClearKeywordAndFieldFilters={clearKeywordAndFieldFilters}
          columns={columnChips}
          hiddenColumns={hiddenColumns}
          onToggleColumn={toggleColumnVisibility}
          onShowAllColumns={showAllColumns}
          onClearSearchAndSort={clearSearchAndSort}
          hasSearchOrSort={!!docKeyword.trim() || !!sortConfig}
          open={sheetFilterOpen}
          sortSlot={
            <div className={style.sheetSortControls}>
              <label className={style.sheetSortLabel} htmlFor="sheet-sort-field">
                정렬
              </label>
              <select
                id="sheet-sort-field"
                className={style.sheetSortSelect}
                value={sortConfig?.fieldId || ""}
                onChange={(e) => handleSortFieldChange(e.target.value)}
              >
                <option value="">없음</option>
                {sortFieldOptions.map((opt) => (
                  <option key={opt.fieldId} value={opt.fieldId}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={`${style.sheetSortDirBtn} ${
                  sortConfig?.direction !== "desc" ? style.sheetSortDirAsc : ""
                }`}
                title={
                  sortConfig?.direction === "desc" ? "내림차순" : "오름차순"
                }
                aria-label={
                  sortConfig?.direction === "desc" ? "내림차순" : "오름차순"
                }
                disabled={!sortConfig}
                onClick={toggleSortDirection}
              >
                <Svg type="caretDown" width="16px" height="16px" />
              </button>
            </div>
          }
        />
      </div>
      )}
      {viewMode === "aiChat" && selectedForm ? (
        <SheetAiChatView
          form={selectedForm}
          printRootRef={aiChatPrintRootRef}
          printTitle={
            showFormTitle ? selectedForm.title || "AI 대화" : undefined
          }
          reloadNonce={aiChatReloadNonce}
          onOpenSession={(session, field) =>
            setAiChatPreview({
              field,
              sessionId: session._id,
            })
          }
          onSessionDeleted={(sessionId) => {
            if (previewSessionId === sessionId) setAiChatPreview(null);
            refreshSheetRows();
          }}
        />
      ) : viewMode === "approval" && selectedForm ? (
        <SheetApprovalListView
          form={selectedForm}
          fields={selectedForm.fields}
          keyword={docKeyword}
          textFilters={textFilters}
          dateFilters={dateFilters}
          reloadKey={approvalReloadKey}
          onStatsChange={setApprovalStats}
          currentUserId={currentUser?.userId}
          currentUserOid={currentUser?._id}
          printRootRef={approvalPrintRootRef}
          printTitle={
            showFormTitle ? selectedForm.title || "결재" : undefined
          }
          openRowId={approvalOpenRowId}
          onOpenHandled={() => setApprovalOpenRowId(null)}
          onDecide={handleApproval}
          onBulkDecide={handleBulkApproval}
          onPrintSelectionChange={handleApprovalPrintSelection}
          canEditRow={(row) =>
            canDeleteAnyRow || isCurrentRowApprover(row)
          }
          onEditRow={openRowInDocEdit}
          canReuseDocument={canReuseOnForm}
          onReuseDocument={reuseSheetRow}
        />
      ) : !isLoading && rows.length === 0 ? (
        <div className={style.sheetEmpty}>아직 응답이 없습니다.</div>
      ) : !isLoading && viewMode === "timetable" && selectedForm ? (
        <SheetTimetableView
          formId={selectedFormId}
          rows={filteredRows}
          fields={
            hiddenColumns.size === 0
              ? selectedForm.fields
              : selectedForm.fields.filter(
                  (f) => f.type === "content" || !hiddenColumns.has(f._id)
                )
          }
          printRootRef={timetablePrintRootRef}
          printTitle={
            showFormTitle ? selectedForm?.title || "기록" : undefined
          }
          onOpenRow={(rowId) => {
            const idx = filteredRows.findIndex((r) => r._id === rowId);
            if (idx >= 0) {
              setDocIndex(idx);
              applyViewMode(selectedFormId, "doc");
            }
          }}
        />
      ) : !isLoading && viewMode === "summary" && selectedForm ? (
        <SheetSummaryView
          form={selectedForm}
          rows={filteredRows}
          visibleFields={visibleFields}
          canManage={canManageSelected}
          printRootRef={summaryPrintRootRef}
          printTitle={
            showFormTitle ? selectedForm.title || "요약" : undefined
          }
        />
      ) : !isLoading && viewMode === "doc" ? (
        /* ── 문서 뷰 (양식형 개별 보기) ── */
        <div className={style.docViewSingle}>
          {filteredRows.length === 0 || !currentDocRow ? (
            <div className={style.sheetEmpty}>표시할 응답이 없습니다.</div>
          ) : (
            <>
              <div
                className={`${style.reviewNav} ${style.noPrint} ${NO_PRINT_CLASS}`}
              >
                <button
                  type="button"
                  className={style.reviewNavBtn}
                  disabled={docIndex <= 0}
                  onClick={() => setDocIndex((i) => Math.max(0, i - 1))}
                  title="이전 응답"
                >
                  <Svg type="chevronLeft" width="18px" height="18px" />
                </button>
                <span className={style.reviewNavCount}>
                  {docIndex + 1} / {filteredRows.length}
                </span>
                <button
                  type="button"
                  className={style.reviewNavBtn}
                  disabled={docIndex >= filteredRows.length - 1}
                  onClick={() =>
                    setDocIndex((i) =>
                      Math.min(filteredRows.length - 1, i + 1)
                    )
                  }
                  title="다음 응답"
                >
                  <Svg type="chevronRight" width="18px" height="18px" />
                </button>
              </div>

              <div
                ref={docPrintRootRef}
                className={sheetPrintRootClass(
                  hidePrintFieldLabels,
                  style.hideFieldLabelsPrint
                )}
              >
                {showFormTitle && (
                  <div className={style.printTitle}>
                    {selectedForm?.title || "기록"}
                  </div>
                )}
                <div className={style.docViewCardHeader}>
                  <div>
                    {showRespondentCol && (
                      <>
                        <span style={{ fontWeight: 600 }}>
                          {currentDocRow._respondentName || "응답자"}
                        </span>
                        {currentDocRow._respondentId && (
                          <span
                            style={{
                              fontSize: "12px",
                              color: "var(--text-color-2)",
                              marginLeft: "4px",
                            }}
                          >
                            ({currentDocRow._respondentId})
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: "8px",
                      alignItems: "center",
                    }}
                  >
                    {showSubmittedAtCol && (
                      <span
                        style={{
                          fontSize: "12px",
                          color: "var(--text-color-2)",
                        }}
                      >
                        {currentDocRow._submittedAt
                          ? new Date(currentDocRow._submittedAt).toLocaleString(
                              "ko-KR",
                              {
                                year: "numeric",
                                month: "2-digit",
                                day: "2-digit",
                                weekday: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )
                          : "-"}
                      </span>
                    )}
                    <span
                      className={`${style.docViewHeaderActions} ${style.noPrint} ${NO_PRINT_CLASS}`}
                    >
                      {canReuseCurrentDoc &&
                        editingRowId !== currentDocRow._id && (
                          <Button
                            type="ghost"
                            onClick={reuseCurrentDocument}
                            style={{ padding: "2px 8px", fontSize: "12px" }}
                            ariaLabel="이 내용으로 새로 작성"
                          >
                            재사용
                          </Button>
                        )}
                      {canEditRowDoc(currentDocRow) &&
                        editingRowId !== currentDocRow._id && (
                          <Button
                            type="ghost"
                            onClick={() => handleDocEditStart(currentDocRow)}
                            style={{ padding: "2px 8px", fontSize: "12px" }}
                          >
                            수정
                          </Button>
                        )}
                      {editingRowId === currentDocRow._id && (
                        <>
                          <Button
                            type="ghost"
                            onClick={handleDocEditSave}
                            style={{ padding: "2px 8px", fontSize: "12px" }}
                          >
                            저장
                          </Button>
                          <Button
                            type="ghost"
                            onClick={() => setEditingRowId(null)}
                            style={{ padding: "2px 8px", fontSize: "12px" }}
                          >
                            취소
                          </Button>
                        </>
                      )}
                      {canDeleteRowDoc(currentDocRow) && (
                        <Button
                          type="ghost"
                          onClick={() => requestDeleteRow(currentDocRow)}
                          style={{
                            padding: "2px 8px",
                            fontSize: "12px",
                            color: "var(--status-error)",
                          }}
                        >
                          삭제
                        </Button>
                      )}
                    </span>
                  </div>
                </div>

                {isQuiz && currentDocRow.data?._quiz_score != null && (
                  <div className={style.quizScoreBanner}>
                    <div className={style.quizScoreText}>
                      <strong>
                        점수: {currentDocRow.data._quiz_score} /{" "}
                        {currentDocRow.data._quiz_total || 0}점
                      </strong>
                    </div>
                  </div>
                )}

                {contentFields.map((field) => {
                  const showAssessment =
                    isAssessment &&
                    selectedForm &&
                    !!field.gradingMethod &&
                    field.gradingMethod !== "none";
                  return (
                    <div key={field._id} className={style.questionItem}>
                      <div className={fieldLabelPrintClass}>
                        <span className={style.questionLabelText}>
                          {field.label}
                        </span>
                        {field.required && (
                          <span className={style.requiredMark}>*</span>
                        )}
                        {field.permission === "owner" && (
                          <span className={style.docViewOwnerBadge}>
                            (관리자)
                          </span>
                        )}
                      </div>
                      <div className={style.docViewValue}>
                        {renderDocFieldValue(
                          currentDocRow,
                          field,
                          editingRowId === currentDocRow._id
                        )}
                      </div>
                      {showAssessment && (
                        <FieldAssessmentInline
                          field={field}
                          form={selectedForm}
                          canManage={canManageSelected}
                          isEditingDoc={
                            editingRowId === currentDocRow._id
                          }
                          gradeDraft={gradeDraft}
                          setGradeDraft={setGradeDraft}
                          assessment={
                            (currentDocRow.data?._assessment ||
                              {}) as TAssessmentData
                          }
                        />
                      )}
                    </div>
                  );
                })}

                {approvalFields.map((field) => (
                  <SheetApprovalDocSection
                    key={field._id}
                    field={field}
                    row={currentDocRow}
                    currentUserId={currentUser?.userId}
                    reason={
                      approvalReason[`${currentDocRow._id}_${field._id}`] || ""
                    }
                    onReasonChange={(value) =>
                      setApprovalReason((p) => ({
                        ...p,
                        [`${currentDocRow._id}_${field._id}`]: value,
                      }))
                    }
                    onApprove={() =>
                      handleApproval(currentDocRow._id, field._id, "approved")
                    }
                    onReject={() =>
                      handleApproval(currentDocRow._id, field._id, "rejected")
                    }
                    onCancel={() =>
                      handleApproval(currentDocRow._id, field._id, "cancelled")
                    }
                  />
                ))}

                {isAssessment && selectedForm && (
                  <SheetAssessmentSection
                    form={selectedForm}
                    row={currentDocRow}
                    canManage={canManageSelected}
                    gradeDraft={gradeDraft}
                    setGradeDraft={setGradeDraft}
                    isSavingGrade={isSavingGrade}
                    onSave={saveAssessmentGrade}
                  />
                )}
              </div>
            </>
          )}
        </div>
      ) : !isLoading ? (
        /* ── 테이블 뷰 ── */
        <div ref={tablePrintRootRef} className={style.sheetTableWrap}>
          {showFormTitle && (
            <div className={style.printTitle}>
              {selectedForm?.title || "기록"}
            </div>
          )}
          <table className={style.sheetTable}>
            <colgroup>
              <col className={style.colRowNum} />
              {showRespondentCol && <col className={style.colRespondent} />}
              {visibleFields.map((f) => (
                <col
                  key={f._id}
                  className={
                    f.type === "multiDate" ||
                    f.type === "textarea" ||
                    f.type === "docResponse"
                      ? style.colWide
                      : style.colField
                  }
                />
              ))}
              {isQuiz && <col className={style.colQuiz} />}
              {isAssessment && <col className={style.colQuiz} />}
              {showSubmittedAtCol && <col className={style.colSubmitted} />}
              <col className={style.colAction} />
            </colgroup>
            <thead>
              <tr>
                <th className={style.rowNumCell}>#</th>
                {showRespondentCol && <th>응답자</th>}
                {visibleFields.map((f) => (
                  <th key={f._id}>
                    {f.label}
                    {f.permission === "owner" && (
                      <span className={style.sheetColOwnerBadge}>
                        (관리자)
                      </span>
                    )}
                  </th>
                ))}
                {isQuiz && <th>점수</th>}
                {isAssessment && <th>평가</th>}
                {showSubmittedAtCol && <th>제출일</th>}
                <th className={style.actionCell} />
              </tr>
            </thead>
            <tbody>
            {filteredRows.map((row, index) => (
              <tr key={row._id}>
                <td className={style.rowNumCell}>{index + 1}</td>
                {showRespondentCol && (
                <td
                  className={style.cellPreviewable}
                  onClick={(e) => {
                    const name = row._respondentName || "";
                    const id = row._respondentId
                      ? ` (${row._respondentId})`
                      : "";
                    openCellPreview(
                      e.currentTarget,
                      `${name}${id}`.trim()
                    );
                  }}
                >
                  {row._respondentName || ""}
                  {row._respondentId && (
                    <span
                      style={{
                        fontSize: "11px",
                        color: "var(--text-color-2)",
                        marginLeft: "4px",
                      }}
                    >
                      ({row._respondentId})
                    </span>
                  )}
                </td>
                )}
                {visibleFields.map((field) => {
                  // 파일 필드 특별 렌더링
                  if (
                    field.type === "file" &&
                    Array.isArray(row.data[field._id])
                  ) {
                    return (
                      <td key={field._id}>
                        {(
                          row.data[field._id] as any[]
                        ).map((f, i) => {
                          if (isFileAnswerLink(f)) {
                            const href = sanitizeHttpUrl(f.url);
                            if (!href) return null;
                            return (
                              <a
                                key={`${href}-${i}`}
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  color: "var(--accent-1)",
                                  textDecoration: "underline",
                                  marginRight: "8px",
                                }}
                              >
                                {linkDisplayTitle({ ...f, url: href })}
                              </a>
                            );
                          }
                          if (!isFileAnswerFile(f)) return null;
                          return (
                          <span
                            key={f.key}
                            style={{
                              color: "var(--accent-1)",
                              textDecoration: "underline",
                              cursor: "pointer",
                              marginRight: "8px",
                            }}
                            onClick={() => setPreviewFile(f)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setPreviewFile(f);
                              }
                            }}
                            role="button"
                            tabIndex={0}
                          >
                            {f.originalName}
                          </span>
                          );
                        })}
                      </td>
                    );
                  }

                  // 서명·손그림: 작은 그림, 위치: 지도 링크
                  if (
                    field.type === "signature" ||
                    field.type === "drawing"
                  ) {
                    // 행마다 이미지 주소를 받지 않게, 표에서는 이름만 두고 눌러서 본다
                    const image = row.data[field._id];
                    const summary = formatSpecialAnswer(field.type, image);
                    return (
                      <td key={field._id}>
                        {isFormImageAnswer(image) ? (
                          <button
                            type="button"
                            className={style.sheetImageAnswerBtn}
                            onClick={() => setPreviewFile(image)}
                          >
                            {summary}
                          </button>
                        ) : (
                          ""
                        )}
                      </td>
                    );
                  }
                  if (field.type === "location") {
                    return (
                      <td key={field._id}>
                        <FormLocationAnswerView
                          value={row.data[field._id]}
                          compact
                        />
                      </td>
                    );
                  }

                  // 승인 필드 특별 렌더링
                  if (field.type === "approval") {
                    return (
                      <td key={field._id}>
                        {renderApprovalCell(row, field)}
                      </td>
                    );
                  }

                  const rawValue = row.data[field._id];
                  const cellValue = formatCellValue(rawValue, field);
                  const displayValue =
                    field.type === "docResponse" && cellValue
                      ? truncatePreview(cellValue)
                      : cellValue;
                  const isEditing =
                    editingCell?.rowId === row._id &&
                    editingCell?.fieldId === field._id;
                  const canEdit = canDeleteAnyRow;
                  const editSource =
                    field.type === "docResponse" || field.type === "date"
                      ? String(rawValue ?? "")
                      : cellValue;

                  const canInlineEdit =
                    canEdit && !SHEET_NON_EDITABLE_FIELD_TYPES.has(field.type);

                  return (
                    <td
                      key={field._id}
                      onClick={(e) => {
                        if (isEditing) return;
                        if (field.type === "aiChat") {
                          setAiChatPreview({ field, row });
                          return;
                        }
                        if (canInlineEdit) {
                          handleCellClick(row._id, field, editSource);
                          return;
                        }
                        openCellPreview(
                          e.currentTarget,
                          cellValue,
                          field.type === "textarea" ||
                            field.type === "docResponse" ||
                            field.type === "multiDate"
                        );
                      }}
                      className={[
                        canInlineEdit ? style.cellEditable : "",
                        style.cellPreviewable,
                        field.type === "textarea" || field.type === "docResponse"
                          ? style.cellTextarea
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" ") || undefined}
                      title={cellValue || undefined}
                    >
                      {isEditing ? (
                        field.type === "textarea" ||
                        field.type === "docResponse" ? (
                          <textarea
                            className={style.cellInput}
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={handleCellSave}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") setEditingCell(null);
                            }}
                            autoFocus
                            rows={4}
                            style={{ resize: "vertical", minHeight: "60px" }}
                          />
                        ) : (
                          <input
                            className={style.cellInput}
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={handleCellSave}
                            onKeyDown={handleCellKeyDown}
                            autoFocus
                          />
                        )
                      ) : (
                        displayValue || ""
                      )}
                    </td>
                  );
                })}
                {isQuiz && (
                  <td>
                    {row.data?._quiz_score != null
                      ? `${row.data._quiz_score} / ${row.data._quiz_total || 0}`
                      : "-"}
                  </td>
                )}
                {isAssessment && (
                  <td>{assessmentStatusOf(row) || "-"}</td>
                )}
                {showSubmittedAtCol && (
                <td>
                  {row._submittedAt
                    ? new Date(row._submittedAt).toLocaleString("ko-KR", {
                        year: "numeric", month: "2-digit", day: "2-digit",
                        weekday: "short", hour: "2-digit", minute: "2-digit",
                      })
                    : "-"}
                </td>
                )}
                <td className={style.actionCell}>
                  {canDeleteRowDoc(row) && (
                    <button
                      className={style.removeBtn}
                      onClick={() => requestDeleteRow(row)}
                      title="삭제"
                    >
                      ×
                    </button>
                  )}
                </td>
              </tr>
            ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {cellPreview && (
        <div
          className={style.cellPreviewOverlay}
          onClick={() => setCellPreview(null)}
        >
          <div
            className={style.cellPreviewPop}
            style={{
              top: cellPreview.top,
              left: cellPreview.left,
              width: cellPreview.width,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={style.cellPreviewText}>{cellPreview.text}</div>
            <button
              type="button"
              className={style.cellPreviewClose}
              onClick={() => setCellPreview(null)}
            >
              닫기
            </button>
          </div>
        </div>
      )}

      {deleteTargetRow && (
        <Popup
          title="응답 삭제"
          setState={(v: boolean) => {
            if (!v && !isDeletingRow) setDeleteTargetRow(null);
          }}
          closeBtn={!isDeletingRow}
          style={{ maxWidth: "420px", width: "100%" }}
          footer={
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "8px",
              }}
            >
              <Button
                type="ghost"
                onClick={() => setDeleteTargetRow(null)}
                disabled={isDeletingRow}
              >
                취소
              </Button>
              <Button
                type="ghost"
                onClick={handleDeleteConfirm}
                disabled={isDeletingRow}
                style={{ color: "var(--status-error)" }}
              >
                {isDeletingRow ? "삭제 중..." : "삭제"}
              </Button>
            </div>
          }
        >
          <div style={{ padding: "8px 4px", lineHeight: 1.6 }}>
            <strong>{deleteTargetRow._respondentName || "응답자"}</strong>
            님의 응답을 삭제하시겠습니까?
            <br />
            이 작업은 되돌릴 수 없습니다.
          </div>
        </Popup>
      )}

      {/* 문서 보기 일괄 인쇄용 (화면 밖 마운트 → printArea) */}
      {docBatchPrintActive && (
        <div
          ref={docBatchPrintRootRef}
          className={`${style.docBatchPrintRoot}${
            hidePrintFieldLabels ? ` ${style.hideFieldLabelsPrint}` : ""
          }`}
          aria-hidden
        >
          {batchPrintRows.map((row, pageIndex) => (
            <div key={row._id} className={style.docBatchPrintPage}>
              {showFormTitle && (
                <div className={style.printTitle}>
                  {selectedForm?.title || "기록"}
                  {batchPrintRows.length > 1
                    ? ` (${pageIndex + 1}/${batchPrintRows.length})`
                    : ""}
                </div>
              )}
              <div className={style.docViewCardHeader}>
                <div>
                  {showRespondentCol && (
                    <>
                      <span style={{ fontWeight: 600 }}>
                        {row._respondentName || "응답자"}
                      </span>
                      {row._respondentId && (
                        <span
                          style={{
                            fontSize: "12px",
                            color: "var(--text-color-2)",
                            marginLeft: "4px",
                          }}
                        >
                          ({row._respondentId})
                        </span>
                      )}
                    </>
                  )}
                </div>
                {showSubmittedAtCol && (
                  <span
                    style={{
                      fontSize: "12px",
                      color: "var(--text-color-2)",
                    }}
                  >
                    {row._submittedAt
                      ? new Date(row._submittedAt).toLocaleString("ko-KR", {
                          year: "numeric",
                          month: "2-digit",
                          day: "2-digit",
                          weekday: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "-"}
                  </span>
                )}
              </div>

              {isQuiz && row.data?._quiz_score != null && (
                <div className={style.quizScoreBanner}>
                  <div className={style.quizScoreText}>
                    <strong>
                      점수: {row.data._quiz_score} /{" "}
                      {row.data._quiz_total || 0}점
                    </strong>
                  </div>
                </div>
              )}

              {contentFields.map((field) => (
                <div key={field._id} className={style.questionItem}>
                  <div className={fieldLabelPrintClass}>
                    <span className={style.questionLabelText}>
                      {field.label}
                    </span>
                    {field.required && (
                      <span className={style.requiredMark}>*</span>
                    )}
                    {field.permission === "owner" && (
                      <span className={style.docViewOwnerBadge}>(관리자)</span>
                    )}
                  </div>
                  <div className={style.docViewValue}>
                    {renderDocFieldValue(row, field, false)}
                  </div>
                </div>
              ))}

              {approvalFields.map((field) => (
                <SheetApprovalDocSection
                  key={field._id}
                  field={field}
                  row={row}
                  currentUserId={currentUser?.userId}
                  reason=""
                  onReasonChange={() => {}}
                  onApprove={() => {}}
                  onReject={() => {}}
                />
              ))}

              {isAssessment && selectedForm && (
                <SheetAssessmentSection
                  form={selectedForm}
                  row={row}
                  canManage={false}
                  gradeDraft={{ byField: {}, final: {} }}
                  setGradeDraft={() => {}}
                  isSavingGrade={false}
                  onSave={() => {}}
                />
              )}
            </div>
          ))}
        </div>
      )}
      {aiChatPreview && selectedForm && (
        <Popup
          setState={() => setAiChatPreview(null)}
          title={aiChatPreview.field.label || "AI 챗봇"}
          closeBtn
          contentScroll
          footer={
            canManageSelected && previewSessionId ? (
              <Button
                type="ghost"
                onClick={() => handleDeleteAiChatSession(previewSessionId)}
                disabled={deletingAiChat}
              >
                {deletingAiChat ? "삭제 중" : "대화 삭제"}
              </Button>
            ) : undefined
          }
        >
          <FormAiChatField
            form={selectedForm}
            formId={selectedForm._id}
            field={aiChatPreview.field}
            value={aiChatPreview.row?.data?.[aiChatPreview.field._id]}
            sessionId={aiChatPreview.sessionId}
            rowId={aiChatPreview.row?._id}
            disabled
            assessmentMode={!!selectedForm.settings?.assessmentMode}
          />
        </Popup>
      )}
      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />
    </div>
  );
};

export default AltSheetView;
