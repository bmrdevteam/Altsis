import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import { Trans, useTranslation } from "react-i18next";
import UserTextTrans from "i18n/UserTextTrans";
import { formatDateTimeWithWeekday } from "i18n/format";
import { dayKeyBriefLabel, dayKeyLabel, isDayKey } from "./formDates";
import { CSV_HEADER, csvDateTime, csvT, decodeCsvFile, sanitizeForCsvExport, sheetCsvRows } from "./sheetCsv";
import { sheetAlterLabel } from "./boardAlterContext";
import style from "./altBoard.module.scss";
import frame from "./sheetFrame.module.scss";
import SheetViewTabs from "./SheetViewTabs";
import { TAltForm, TAltFormField, TAssessmentData } from "types/altForm";
import {
  availableViewModes,
  deepLinkViewMode,
  defaultViewMode,
  formSupportsApproval,
  readStoredViewMode,
  TSheetViewMode,
  writeStoredViewMode,
} from "./sheetViewMode";
import RecordSheet, { TSavedCell } from "./recordSheet/RecordSheet";
import SheetIcon from "./recordSheet/SheetIcon";
import { fieldColumn, sheetColumn } from "./recordSheet/sheetCells";
import { useStableRows } from "./recordSheet/useStableRows";
import { useGrowingRows } from "./useGrowingRows";
import { preloadSheetEngine } from "./recordSheet/loadSheetEngine";
import { useWideScreen } from "./recordSheet/useWideScreen";
import { readPanelOpen, writePanelOpen } from "./recordSheet/panelOpen";
import sheetStyle from "./recordSheet/recordSheet.module.scss";
import { wantedRowFields } from "./sheetRowFields";
import { useSheetRows } from "./useSheetRows";
import { useDocViewRow } from "./useDocViewRow";
import { TAltSheetRow, TApprovalListStats } from "types/altSheet";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { messageFromResponse } from "hooks/_message";
import useSheetCellsAPI from "hooks/useSheetCellsAPI";
import { useAuth } from "contexts/authContext";
import useOutsideClick from "hooks/useOutsideClick";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import { MarkdownEditor, MarkdownWysiwygView } from "components/markdown";
import QuizScoreBanner, { quizScoreCell } from "./QuizScoreBanner";
import useQuizGrading from "./useQuizGrading";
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
import { countFormQuestions } from "utils/formQuestions";
import { nameWithLoginId, rowLoginId } from "utils/personId";
import { pickedPersonText } from "utils/pickedPerson";
import { NO_PRINT_CLASS, printArea } from "utils/printArea";
import { shownStepLabel } from "utils/approvalStepLabel";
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
import { isBlankAddedRow, matchesOccurrence, OCCURRENCE_KEY, occurrenceLabelOf } from "./rowOccurrence";
import SheetTimetableView, {
  getTimetableAxisFields,
} from "./SheetTimetableView";
import SheetSummaryView from "./SheetSummaryView";
import { isOpenSlot } from "./preRegOptions";
import SheetApprovalListView from "./SheetApprovalListView";
import { countRespondents } from "./guest/countRespondents";
import ActivityOutputView from "./output/ActivityOutputView";
import { pickedApproverIds } from "./pickedApproverIds";
import RecordButton from "./record/RecordButton";
import OutputBar from "./output/OutputBar";
import type { TOutputView } from "./output/OutputViewSwitch";
import { defaultOutputView } from "./output/defaultOutputView";
import outputStyle from "./output/output.module.scss";
import SheetApprovalDocSection from "./SheetApprovalDocSection";
import { confirmDecisionReason, TApprovalDecision } from "./ApprovalReasonField";
import OrphanAnswers from "./OrphanAnswers";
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
import FormAiChatAnswer from "./FormAiChatAnswer";
import SheetAiChatView from "./SheetAiChatView";
import { formatAiChatCell, isAiChatFieldType, parseAiChatSummary } from "./formAiChat";
import { formatReadableValue } from "./formFieldDisplay";
import {
  canReuseViewedDocument,
  copyRowDataForReuse,
  filterReusedPickPeople,
  formatReusedDroppedNotice,
} from "./reuseResponseDraft";
import { getRequiredResponseCount, spentResponseCount } from "./activityStatusVisual";
import {
  getOpenOccurrences,
  hasSubmittedOccurrence,
  isWeekdayScheduleEnabled,
  isWithinFormPeriod,
} from "./weekdaySchedule";
import { isDraftSheetRow } from "./sheetRowDraft";
import SheetCellInput, { isNumberField, sheetCellSaveValue } from "./SheetCellInput";
import { firstOutOfRangeField, maxScoreOf, scoreInputId } from "./gradeScore";
import { docEditDirty, gradeDraftDirty, gradeDraftFromAssessment, gradePatchFromDraft } from "./sheetUnsavedWork";
import { leaveMessage } from "hooks/useLeaveGuard"; import useActivityLeave from "./useActivityLeave";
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

/** 시트에서 고치지 않는 칸: 저마다의 화면에서 바꾸는 종류와 셈한 값 */
const isFixedCell = (field: TAltFormField) => SHEET_NON_EDITABLE_FIELD_TYPES.has(field.type) || !!field.validation?.calc;

const resolveViewMode = (
  formId: string,
  form: TAltForm | undefined,
  mode?: TSheetViewMode,
  canViewAll = false
): TSheetViewMode => {
  const next = mode ?? readStoredViewMode(formId) ?? defaultViewMode(form);
  if (next === "timetable" && !formSupportsTimetable(form)) return "doc";
  if (next === "aiChat" && !formSupportsAiChatView(form, canViewAll)) {
    return "doc";
  }
  if (next === "approval" && !formSupportsApproval(form)) return "doc";
  return next;
};

/** 여백 없이 틀을 채우는 보기만 따로 둔다 */
const BODY_CLASS: Partial<Record<TSheetViewMode, string>> = {
  table: frame.bodyTable,
  approval: frame.bodyApproval,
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
  const { t } = useTranslation("forms");
  const { AltFormAPI, AltSheetRowAPI, PostAPI } = useAPIv2();
  const { UAltSheetCells } = useSheetCellsAPI();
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
    if (!initialFormId) return "doc";
    const form = forms.find((f) => f._id === initialFormId);
    if (initialRowId) return deepLinkViewMode(form, !!initialEdit);
    return resolveViewMode(
      initialFormId,
      form,
      undefined,
      form ? canViewAllRowsForForm?.(form) ?? canManage : false
    );
  });
  const appliedInitialRowRef = useRef<string | null>(null);
  /** 활동 목록이 오기 전에 주소로 들어와, 어떤 활동인지 모른 채 보기를 정했는지(#2635) */
  const modeUnsureRef = useRef(!!initialFormId && !forms.some((f) => f._id === initialFormId));
  const [approvalOpenRowId, setApprovalOpenRowId] = useState<string | null>(
    null
  );
  /** 결재 보기: 일괄 인쇄로 체크한 문서 id */
  const [approvalPrintIds, setApprovalPrintIds] = useState<string[]>([]);
  /** 결재 보기: 인쇄 직전에 본문까지 받아 둔 행 */
  const [approvalPrintRows, setApprovalPrintRows] = useState<TAltSheetRow[]>([]);
  const [approvalStats, setApprovalStats] = useState<TApprovalListStats | null>(null);
  /** 결재 보기 목록을 처음부터 다시 받게 하는 값 */
  const [approvalReloadKey, setApprovalReloadKey] = useState(0);

  const handleApprovalPrintSelection = useCallback((next: string[]) => {
    setApprovalPrintIds((prev) =>
      prev.length === next.length && prev.every((id, i) => id === next[i])
        ? prev
        : next
    );
  }, []);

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
  /** 직접 고른 보기. 고르지 않은 활동은 defaultOutputView를 따른다 */
  const [pickedOutput, setPickedOutput] = useState<{ form: string; view: TOutputView } | null>(null);
  const outputRef = useRef<HTMLDivElement>(null);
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
  useEffect(() => {
    if (!modeUnsureRef.current || !selectedForm) return;
    modeUnsureRef.current = false;
    if (selectedForm._id !== initialFormId) return;
    setViewMode(
      initialRowId
        ? deepLinkViewMode(selectedForm, !!initialEdit)
        : resolveViewMode(selectedForm._id, selectedForm, undefined, formAllowsAllRows(selectedForm))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 활동이 처음 온 때 한 번만 정한다
  }, [selectedForm]);

  const refreshSheetRows = () => {
    if (!selectedFormId) return;
    if (viewMode === "approval") return setApprovalReloadKey((k) => k + 1);
    reloadRows();
  };
  const alterRowsRef = useRef(refreshSheetRows); alterRowsRef.current = refreshSheetRows; // Alter가 승인·채점하면 열린 응답 표도 다시 읽는다(#2751)
  useEffect(() => onAlterRefresh("boards", () => alterRowsRef.current()), []);

  const previewSessionId =
    aiChatPreview?.sessionId ||
    parseAiChatSummary(
      aiChatPreview?.row?.data?.[aiChatPreview.field._id]
    )?.sessionId;

  const handleDeleteAiChatSession = async (sessionId: string) => {
    if (!selectedForm || !sessionId || deletingAiChat) return;
    if (
      !window.confirm(
        t("sheet.confirm.deleteChat")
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
      // 「출력」을 보고 있으면 종이만(제출자 줄·결재 카드는 화면용)
      const paper = docPrintRootRef.current?.querySelector<HTMLElement>("[data-output-paper]");
      printArea(paper ?? docPrintRootRef.current, paper ? { title: selectedForm?.title } : undefined);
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
    setTablePrintActive(true);
  };

  // 표시할 필드: 문서(content) 제외. 관리자는 전체, 응답자는 respondent + visibleToRespondent
  // 검색·정렬·시트가 이 목록이 바뀔 때마다 모든 응답을 다시 셈하므로, 양식이 그대로면 같은 목록을 쓴다
  const allVisibleFields: TAltFormField[] = useMemo(
    () =>
      selectedForm
        ? (canManageSelected
            ? selectedForm.fields
            : selectedForm.fields.filter(
                (f) =>
                  f.permission === "respondent" ||
                  (f.permission === "owner" &&
                    (f.visibleToRespondent || selectedForm.settings.showOwnerFields))
              )
          ).filter((f) => f.type !== "content")
        : [],
    [selectedForm, canManageSelected]
  );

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
  const viewModes = availableViewModes({
    approval: supportsApproval,
    timetable: supportsTimetable,
    aiChat: supportsAiChatView,
  });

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

  // 결재 보기는 목록이 쪽 단위로 직접 받으므로 전체 행(본문 포함)을 받지 않는다.
  // 표 보기는 보이는 칸(과 필터·정렬 칸)만 받는다.
  const needsFullRows = viewMode !== "approval";
  const {
    rows,
    setRows,
    isLoading,
    reload: reloadRows,
    ...rowLoader
  } = useSheetRows({
    formId: selectedFormId,
    enabled: needsFullRows,
    wanted: wantedRowFields({
      viewMode,
      visibleFieldIds: visibleFields.map((f) => f._id),
      keyword: docKeyword,
      textFilters,
      dateFilters,
      sortFieldId: sortConfig?.fieldId,
    }),
    fetchRows: (query) =>
      AltSheetRowAPI.RAltSheetRows({ query }).then((res) => res.rows),
    onError: ALERT_ERROR,
  });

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

  const formatCellValue = (value: any, field?: TAltFormField, tr = t): string => {
    if (value === null || value === undefined) return "";

    if (field?.type === "aiChat") {
      return formatAiChatCell(value);
    }

    if (field?.type === "userSelect" && typeof value === "object") {
      return value.userName ? pickedPersonText(value) : "";
    }

    if (field?.type === "circulation" && Array.isArray(value)) {
      return value
        .map((u: any) => (u?.userName ? nameWithLoginId(u) : u?.userId || ""))
        .filter(Boolean)
        .join(", ");
    }

    if (field?.type === "approval" && typeof value === "object") {
      const overall = value.overallStatus || value.status || "";
      const statusLabels: Record<string, string> = {
        pending: tr("sheet.cell.pending"),
        approved: tr("sheet.cell.approved"),
        rejected: tr("sheet.cell.rejected"),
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

    if (field?.type === "date" && value && isDayKey(value)) return dayKeyLabel(value);

    if (field?.type === "multiDate" && Array.isArray(value)) {
      return value.map((v: string) => (isDayKey(v) ? dayKeyBriefLabel(v) : v)).join(", ");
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
    const formatted = formatCellValue(value, field, csvT); // CSV 값은 화면 언어를 따르지 않는다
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
    if (labels.length === 0) return t("sheet.search.default");
    return t("sheet.search.fields", { labels: labels.join(", ") });
  }, [allVisibleFields, t]);

  const clearKeywordAndFieldFilters = () => {
    setDocKeyword("");
    setTextFilters({});
    setDateFilters({});
  };

  const clearSearchAndSort = () => {
    clearKeywordAndFieldFilters();
    setSortConfig(null);
  };

  /** 「요일마다」 활동이면 응답의 회차 글(#2632), 아니면 null */
  const occurrenceOf = useMemo(() => occurrenceLabelOf(selectedForm), [selectedForm]);

  const sheetFilterFields = useMemo(
    () => [
      ...allVisibleFields.map((f) => ({
        key: f._id,
        label: f.label || t("sheet.col.item"),
        type: f.type,
      })),
      ...(occurrenceOf ? [{ key: OCCURRENCE_KEY, label: t("sheet.col.occurrence"), type: "text" }] : []),
      { key: SUBMITTED_AT_FILTER_KEY, label: t("sheet.col.submittedAt"), type: "date" },
    ],
    [allVisibleFields, occurrenceOf, t]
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
  const showOccurrenceCol = !!occurrenceOf && !hiddenColumns.has(OCCURRENCE_KEY);
  const showFormTitle = !hiddenColumns.has("_formTitle");
  const hidePrintFieldLabels = hideFieldLabelsOnPrint(showFormTitle);
  const fieldLabelPrintClass = sheetFieldLabelClass(
    style.questionLabel,
    hidePrintFieldLabels
  );

  const columnChips: TSheetColumnChip[] = useMemo(
    () => [
      { fieldId: "_formTitle", label: t("sheet.col.formTitle") },
      { fieldId: "_respondent", label: t("sheet.col.respondent") },
      ...allVisibleFields.map((f) => ({
        fieldId: f._id,
        label: f.label,
      })),
      ...(occurrenceOf ? [{ fieldId: OCCURRENCE_KEY, label: t("sheet.col.occurrence") }] : []),
      { fieldId: "_submittedAt", label: t("sheet.col.submittedAt") },
    ],
    [allVisibleFields, occurrenceOf, t]
  );

  const sortFieldOptions = useMemo(() => {
    const options: { fieldId: string; label: string }[] = [
      { fieldId: "_respondent", label: t("sheet.col.respondent") },
      ...allVisibleFields.map((f) => ({ fieldId: f._id, label: f.label })),
    ];
    if (isQuiz) {
      options.push({ fieldId: "_quiz_score", label: t("sheet.col.score") });
    }
    options.push({ fieldId: "_submittedAt", label: t("sheet.col.submittedAt") });
    return options;
  }, [allVisibleFields, isQuiz, t]);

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
        const submittedLabel = formatDateTimeWithWeekday(row._submittedAt).toLowerCase();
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
  const orderedRows = useMemo(() => {
    let result = keywordRows;
    if (hasSheetFieldFilters(textFilters, dateFilters)) {
      const { [OCCURRENCE_KEY]: occurrenceQuery = "", ...fieldTexts } = textFilters;
      if (occurrenceOf) result = result.filter((row) => matchesOccurrence(occurrenceOf(row), occurrenceQuery));
      result = result.filter((row) =>
        rowMatchesFieldFilters(
          row,
          fieldTexts,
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

        // 숫자 항목은 글자로 저장된 답도 크기로 견준다(#2613)
        if (isNumberField(allVisibleFields.find((f) => f._id === fieldId)) && aVal !== "" && bVal !== "" && Number.isFinite(Number(aVal)) && Number.isFinite(Number(bVal))) { aVal = Number(aVal); bVal = Number(bVal); }
        if (typeof aVal === "number" && typeof bVal === "number") {
          return direction === "asc" ? aVal - bVal : bVal - aVal;
        }
        const cmp = String(aVal).localeCompare(String(bVal), "ko");
        return direction === "asc" ? cmp : -cmp;
      });
    }

    return result;
  }, [keywordRows, sortConfig, allVisibleFields, textFilters, dateFilters, occurrenceOf]);

  // 시트: 넓은 화면에서 모든 응답을 고칠 수 있는 사람에게만. 나머지는 예전 표를 본다.
  const wideScreen = useWideScreen();
  const [sheetFailed, setSheetFailed] = useState(false);
  const sheetOn = viewMode === "table" && canDeleteAnyRow && wideScreen && !sheetFailed;
  const [panelOpen, setPanelOpen] = useState(readPanelOpen);
  const togglePanel = () => {
    if (panelOpen && !confirmLeaveDoc()) return;
    writePanelOpen(!panelOpen);
    setPanelOpen(!panelOpen);
  };
  const sheetUnsaved = useRef<() => "none" | "pending" | "invalid">(() => "none");
  // 엔진이 커서, 응답을 받는 동안 함께 받는다
  useEffect(() => {
    if (sheetOn) preloadSheetEngine();
  }, [sheetOn]);
  const rowOrderKey = JSON.stringify([selectedFormId, docKeyword, textFilters, dateFilters, sortConfig]);
  const filteredRows = useStableRows(orderedRows, rows, rowOrderKey, sheetOn);
  const sheetColumns = useMemo(
    () => [
      ...(showRespondentCol ? [sheetColumn("_respondent", t("sheet.col.respondent"))] : []),
      ...allVisibleFields.filter((f) => !hiddenColumns.has(f._id)).map(fieldColumn),
      ...(isQuiz ? [sheetColumn("_score", t("sheet.col.score"))] : []),
      ...(isAssessment ? [sheetColumn("_assessment", t("sheet.col.assessment"))] : []),
      ...(showOccurrenceCol ? [sheetColumn(OCCURRENCE_KEY, t("sheet.col.occurrence"))] : []),
      ...(showSubmittedAtCol ? [sheetColumn("_submittedAt", t("sheet.col.submittedAt"))] : []),
    ],
    [allVisibleFields, hiddenColumns, showRespondentCol, showOccurrenceCol, showSubmittedAtCol, isQuiz, isAssessment, t]
  );
  /** 시트의 잠긴 열에 보일 글 (예전 표와 같은 글) */
  const sheetLockedText = (row: TAltSheetRow, key: string): string => {
    if (key === "_respondent") return rowLoginId(row) ? `${nameOrSlot(row)} (${row._respondentId})` : nameOrSlot(row);
    if (key === "_score") return quizScoreCell(row.data);
    if (key === "_assessment") return assessmentStatusOf(row) || "-";
    if (key === OCCURRENCE_KEY) return occurrenceOf?.(row) ?? "-";
    if (key === "_submittedAt") return row._submittedAt ? formatDateTimeWithWeekday(row._submittedAt) : "-";
    return truncatePreview(formatCellValue(row.data?.[key], selectedForm?.fields.find((f) => f._id === key)));
  };
  const applySavedCells = (cells: TSavedCell[]) => {
    const byRow = new Map<string, Record<string, unknown>>();
    for (const { row, field, value } of cells) byRow.set(row, { ...byRow.get(row), [field]: value });
    setRows((prev) =>
      prev.map((row) => {
        const data = byRow.get(String(row._id));
        return data ? { ...row, data: { ...row.data, ...data } } : row;
      })
    );
  };
  const openRowBeside = (rowId: string) => {
    const index = filteredRows.findIndex((row) => String(row._id) === rowId);
    if (index >= 0 && index !== docIndex && (!panelOpen || confirmLeaveDoc())) setDocIndex(index);
  };
  /** 인쇄하는 동안 예전 표에 모든 행을 그린다. 시트는 캔버스라 인쇄할 수 없어 그 표를 화면 밖에 둔다. */
  const [tablePrintActive, setTablePrintActive] = useState(false);
  useEffect(() => {
    if (!tablePrintActive) return;
    const request = requestAnimationFrame(() =>
      printArea(tablePrintRootRef.current, { onComplete: () => setTablePrintActive(false) })
    );
    return () => cancelAnimationFrame(request);
  }, [tablePrintActive]);
  const growing = useGrowingRows(filteredRows.length, rowOrderKey, tablePrintRootRef, tablePrintActive);

  const batchPrintRows =
    viewMode === "approval" ? approvalPrintRows : filteredRows;

  /** 결재 보기: 체크한 문서를 본문까지 받아 일괄 인쇄 */
  const handleApprovalBatchPrint = async () => {
    if (approvalPrintIds.length === 0) {
      window.alert(t("sheet.print.pickDocs"));
      return;
    }
    if (
      approvalPrintIds.length > 30 &&
      !window.confirm(
        t(approvalPrintIds.length === 1 ? "sheet.print.confirmDocsOne" : "sheet.print.confirmDocsMany", { n: approvalPrintIds.length })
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
        window.alert(t("sheet.print.none"));
        return;
      }
      setApprovalPrintRows(ordered);
      setDocBatchPrintActive(true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleDocBatchPrint = async () => {
    if (viewMode === "approval") {
      handleApprovalBatchPrint();
      return;
    }
    if (batchPrintRows.length === 0) {
      window.alert(t("sheet.print.none"));
      return;
    }
    if (
      batchPrintRows.length > 30 &&
      !window.confirm(
        t(batchPrintRows.length === 1 ? "sheet.print.confirmRowsOne" : "sheet.print.confirmRowsMany", { n: batchPrintRows.length })
      )
    ) {
      return;
    }
    // 문서 보기 목록은 칸 없이 받았으므로 인쇄할 문서를 본문까지 받는다
    if (await rowLoader.fullRowsFor(batchPrintRows)) setDocBatchPrintActive(true);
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

  const jumpToRowRef = useRef<string | null>(null);
  useEffect(() => {
    const idx = jumpToRowRef.current ? filteredRows.findIndex((r) => String(r._id) === jumpToRowRef.current) : -1;
    if (idx >= 0) { setDocIndex(idx); jumpToRowRef.current = null; }
  }, [filteredRows]);
  const currentDocRowId = filteredRows[docIndex]?._id ?? null;

  // 문서 보기에서 행·모드 전환 시 편집 모드 종료
  useEffect(() => {
    setEditingRowId(null);
    setDocEditData({});
  }, [currentDocRowId, viewMode]);

  const applyRowData = (updated: TAltSheetRow) =>
    setRows((prev) =>
      prev.map((r) => (r._id === updated._id ? { ...r, data: updated.data } : r))
    );

  /** 응답 하나를 펼쳐 보이는 중인지: 문서 보기 전체, 또는 시트 옆 칸 */
  const docShown = viewMode === "doc" || (sheetOn && panelOpen);
  const currentDocRow = useDocViewRow(filteredRows, docIndex, docShown, rowLoader);
  // 저장하지 않은 채점·편집이 있으면 응답을 넘기거나 나가기 전에 묻는다(#2612)
  const quizGrading = useQuizGrading({ form: selectedForm, row: docShown ? currentDocRow : null, canGrade: !!canManageSelected, onSaved: applyRowData });
  const docDirty = () => docShown && (quizGrading.dirty || docEditDirty(editingRowId, docEditData, currentDocRow) || (isAssessment && !!currentDocRow && gradeDraftDirty(gradeDraft, currentDocRow.data?._assessment as TAssessmentData)));
  const confirmLeaveDoc = () => !docDirty() || window.confirm(leaveMessage());
  const { exit } = useActivityLeave(() => docDirty() || sheetUnsaved.current() !== "none", () => onFormDeselect?.());
  /** 보기를 바꿀 때: 기다리는 칸은 저장되지만, 넣을 수 없는 값은 사라지므로 묻는다 */
  const confirmLeaveView = () =>
    sheetUnsaved.current() === "invalid" ? window.confirm(leaveMessage()) : confirmLeaveDoc();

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
      mySubmittedCount: spentResponseCount(selectedForm, mySubmitted),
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
        // 목록에는 학교 후보가 없다. 낼 때 서버가 다시 보므로 먼저 고른 사람을 그대로 둔다
        .concat(selectedForm.settings?.approverRange === "school" ? pickedApproverIds(row.data, selectedForm.fields) : [])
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
    label: sheetAlterLabel(boardName, selectedForm?.title, !!selectedForm),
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
      if (selectedForm && firstOutOfRangeField(selectedForm, draft)) throw new Error("SCORE_OUT_OF_RANGE"); // 고칠 점수가 남은 응답은 건너뛴다
      const { row } = await AltSheetRowAPI.UAltSheetRowAssessment({
        params: { _id: rowId },
        data: { byField: draft.byField, final: draft.final },
      });
      return row;
    },
    boardName,
  });

  // 문서 행 변경 시 채점 초안 동기화
  useEffect(() => {
    setGradeDraft(currentDocRow && isAssessment ? gradeDraftFromAssessment(currentDocRow.data?._assessment as TAssessmentData) : { byField: {}, final: {} });
  }, [currentDocRowId, isAssessment, currentDocRow?.data?._assessment]);

  const saveAssessmentGrade = async (opts?: {
    finalize?: boolean;
    unfinalize?: boolean;
  }) => {
    if (!currentDocRow || !canManageSelected || !selectedForm) return;
    const badScore = firstOutOfRangeField(selectedForm, gradeDraft);
    if (badScore) {
      // 칸 아래에 알림이 이미 떠 있다. 문서를 고치는 중이라 칸이 없으면 창으로 알린다(#2612)
      const input = document.getElementById(scoreInputId(badScore._id));
      if (input) input.focus();
      else alert(`${badScore.label}: ${t("grade.scoreRange", { max: maxScoreOf(badScore) })}`);
      return;
    }
    setIsSavingGrade(true);
    try {
      const { row } = await AltSheetRowAPI.UAltSheetRowAssessment({
        params: { _id: currentDocRow._id },
        data: {
          ...gradePatchFromDraft(gradeDraft, currentDocRow.data?._assessment as TAssessmentData), // 지운 점수는 비움으로(#2612)
          finalize: opts?.finalize,
          unfinalize: opts?.unfinalize,
        },
      });
      setRows((prev) => prev.map((r) => (r._id === row._id ? row : r)));
      if (opts?.finalize) alert(t("sheet.assess.finalizedAlert"));
      else if (opts?.unfinalize) alert(t("sheet.assess.unfinalizedAlert"));
      else alert(t("sheet.assess.savedAlert"));
    } catch (err) {
      alert(messageFromResponse(err)); // 채점하지 않은 항목 등 까닭만
    } finally {
      setIsSavingGrade(false);
    }
  };

  const assessmentStatusOf = (row: TAltSheetRow, tr = t) => {
    const status = row.data?._assessment?.final?.status;
    if (status === "finalized") return tr("sheet.assess.finalized");
    if (row.data?._assessment) return tr("sheet.assess.pending");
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
    if (isFixedCell(field)) return;
    setEditingCell({ rowId, fieldId: field._id });
    // date는 표시용 포맷이 아니라 YYYY-MM-DD 원본을 편집
    setEditValue(currentValue || "");
  };

  const handleCellSave = async () => {
    if (!editingCell) return;
    const cell = editingCell;
    const field = selectedForm?.fields.find((f) => f._id === cell.fieldId);
    const value = field ? sheetCellSaveValue(field, editValue) : editValue; // 숫자 칸은 수로(#2613)
    try {
      await AltSheetRowAPI.UAltSheetRow({ params: { _id: cell.rowId }, data: { data: { [cell.fieldId]: value } } });
      setRows((prev) => prev.map((r) => (r._id === cell.rowId ? { ...r, data: { ...r.data, [cell.fieldId]: value } } : r)));
    } catch (err) {
      ALERT_ERROR(err);
    }
    // 저장하는 사이 옆 칸을 열었으면 그 칸은 닫지 않는다(#2613)
    setEditingCell((now) => (now?.rowId === cell.rowId && now?.fieldId === cell.fieldId ? null : now));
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
        jumpToRowRef.current = String(newRows[0]._id); // 만든 응답으로 옮겨 간다(#2615)
      }
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  // 승인/반려/승인취소 처리
  /** 서버가 돌려준 행의 응답 값으로 목록을 맞춘다 */
  const handleApproval = async (
    rowId: string,
    fieldId: string,
    status: TApprovalDecision,
    reasonOverride?: string
  ) => {
    const inflightKey = `${rowId}_${fieldId}`;
    if (approvalInflight.current.has(inflightKey)) return false;
    if (status === "cancelled" && !window.confirm(t("sheet.approval.cancelConfirm"))) return false;
    const reason =
      status === "cancelled"
        ? ""
        : (reasonOverride ?? approvalReason[`${rowId}_${fieldId}`] ?? "");
    if (!confirmDecisionReason(status, reason)) return false;
    approvalInflight.current.add(inflightKey);
    try {
      const { row } = await AltSheetRowAPI.UAltSheetRow({
        params: { _id: rowId },
        data: { data: { [fieldId]: { status, reason } } },
      });
      applyRowData(row);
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

  const nameOrSlot = (row: TAltSheetRow) =>
    row._respondentName || t(isOpenSlot(selectedForm, row) ? "sheet.openSlot" : "sheet.col.respondent");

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
      const { openSlot } = await AltSheetRowAPI.DAltSheetRow({ params: { _id: rowId } });
      setRows((prev) => (openSlot ? prev.map((r) => (r._id === rowId ? openSlot : r)) : prev.filter((r) => r._id !== rowId)));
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
  const handleCsvDownload = async () => {
    // 문서 보기 목록에는 칸 값이 없으므로 내보낼 칸까지 받는다
    const csvRows = await rowLoader.fullRowsFor(filteredRows, visibleFields.map((f) => f._id));
    if (!selectedForm || !csvRows?.length) return;

    const headers: string[] = [CSV_HEADER.no, CSV_HEADER.respondent];
    for (const field of visibleFields) headers.push(field.label);
    if (isQuiz) { headers.push(CSV_HEADER.score); headers.push(CSV_HEADER.total); }
    if (isAssessment) { headers.push(CSV_HEADER.assessment); }
    headers.push(CSV_HEADER.submittedAt);

    const escapeCsv = (val: string) => {
      if (val.includes(",") || val.includes('"') || val.includes("\n")) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };

    const lines = [headers.map(escapeCsv).join(",")];
    for (let i = 0; i < csvRows.length; i++) {
      const row = csvRows[i];
      const cells: string[] = [
        String(i + 1),
        row._respondentName
          ? `${row._respondentName}(${rowLoginId(row)})`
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
        cells.push(assessmentStatusOf(row, csvT));
      }
      cells.push(row._submittedAt ? csvDateTime(row._submittedAt) : ""); // 다시 올려도 읽히는 「YYYY-MM-DD HH:mm」(#2614)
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

  // CSV 업로드: 따옴표를 아는 해석기로 읽고, 응답자·제출일을 잇고, 저장 전에 몇 개인지 묻는다(#2614)
  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selectedForm) return;
    const dataRows = sheetCsvRows(decodeCsvFile(await file.arrayBuffer()));
    if (dataRows.length === 0) return alert(t("sheet.csv.nothing"));
    try {
      const plan = await AltSheetRowAPI.CAltSheetRowImportCsv({ data: { form: selectedForm._id, rows: dataRows, dryRun: true } });
      const miss = plan.unmatched?.length ? t(plan.unmatched.length === 1 ? "sheet.csv.unmatchedOne" : "sheet.csv.unmatchedMany", { n: plan.unmatched.length, ids: plan.unmatched.slice(0, 5).join(", ") }) : "";
      if (!window.confirm(t(plan.created === 1 ? "sheet.csv.confirmImportOne" : "sheet.csv.confirmImportMany", { n: plan.created, miss }))) return;
      const { rows: newRows, created } = await AltSheetRowAPI.CAltSheetRowImportCsv({ data: { form: selectedForm._id, rows: dataRows } });
      setRows((prev) => [...prev, ...newRows]);
      alert(t(created === 1 ? "sheet.csv.importedOne" : "sheet.csv.importedMany", { n: created }));
    } catch (err) {
      ALERT_ERROR(err);
    }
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
              {shownStepLabel(s.label)}
              {s.approver ? `·${s.approver.userName}` : ""}
            </span>
          ))}
        </div>
        <span
          className={`${style.approvalBadge} ${statusClass}`}
          style={{ fontSize: "11px", padding: "1px 6px" }}
        >
          {status === "approved"
            ? t("sheet.approval.final")
            : status === "rejected"
              ? t("sheet.approval.rejected")
              : current
                ? t("sheet.approval.waitingStep", { step: shownStepLabel(current.label) })
                : t("sheet.approval.waiting")}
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
                color: "var(--status-warning-text)",
                background: "var(--status-warning-bg)",
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleApproval(row._id, field._id, "cancelled");
              }}
            >
              {t("sheet.approval.cancel")}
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
              placeholder={t("sheet.approval.reason")}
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
                  color: "var(--status-success-text)",
                  background: "var(--status-success-bg)",
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleApproval(row._id, field._id, "approved");
                }}
              >
                {t("sheet.approval.approve")}
              </button>
              <button
                className={style.approvalActionBtn}
                style={{
                  color: "var(--status-error-text)",
                  background: "var(--status-error-bg)",
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleApproval(row._id, field._id, "rejected");
                }}
              >
                {t("sheet.approval.reject")}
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
    // 본문까지 받은 문서(currentDocRow)가 와야 편집을 연다
    if (String(currentDocRow?._id) !== String(pendingDocEditRowId)) return;
    setPendingDocEditRowId(null);
    if (currentDocRow && canEditRowDoc(currentDocRow)) {
      handleDocEditStart(currentDocRow);
    }
  }, [pendingDocEditRowId, viewMode, currentDocRow]);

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
        if (isFixedCell(field)) {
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
      const { row: saved } = await AltSheetRowAPI.UAltSheetRow({
        params: { _id: editingRowId },
        data: { data: editableData },
      });
      setRows((prev) =>
        prev.map((r) =>
          r._id === editingRowId
            ? { ...r, data: { ...r.data, ...editableData, ...saved?.data } }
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
        (!isFixedCell(field) &&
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
                placeholder={t("sheet.input.docResponse")}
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
              <option value="">{t("renderer.input.select")}</option>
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
        <FormAiChatAnswer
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
        <span className={style.ratingReadonly} aria-label={t("sheet.rating.aria", { n, max })}>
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
              <h3 className={style.formSectionTitle}>{t("sheet.list.title")}</h3>
              <span className={style.formSectionCount}>0</span>
            </div>
          </div>
          <div className={style.formSectionBody}>
            <div className={style.emptyState}>
              {canManage
                ? t("sheet.list.needForm")
                : t("sheet.list.nonePublic")}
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
              <h3 className={style.formSectionTitle}>{t("sheet.list.title")}</h3>
              <span className={style.formSectionCount}>
                {filteredForms.length}
              </span>
            </div>
            <div className={style.formSectionStats}>
              {sharedCount > 0 && (
                <span>
                  <Trans t={t} i18nKey="sheet.list.shared" values={{ n: sharedCount }} components={{ b: <strong /> }} />
                </span>
              )}
              <span>
                <Trans t={t} i18nKey="sheet.list.total" values={{ n: responseSum }} components={{ b: <strong /> }} />
              </span>
              <button
                type="button"
                className={style.formCardIconBtn}
                title={t("sheet.print.one")}
                aria-label={t("sheet.print.one")}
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
            <div className={style.printTitle}>{t("sheet.list.title")}</div>
            {filteredForms.length === 0 ? (
              <div className={style.emptyState}>
                {hasRecordsFilters
                  ? t("sheet.list.emptyFiltered")
                  : t("sheet.list.empty")}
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
                    title={t("sheet.list.open")}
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
                            {t(countFormQuestions(form.fields) === 1 ? "sheet.list.itemCountOne" : "sheet.list.itemCountMany", { n: countFormQuestions(form.fields) })}
                          </span>
                          {(form.responseCount ?? 0) > 0 && (
                            <span className={style.responseCount}>
                              {form.settings.allowMultipleResponses
                                ? t(form.responseCount === 1 ? "sheet.list.responsesOne" : "sheet.list.responsesMany", { n: form.responseCount })
                                : t("sheet.list.submitters", { n: form.responseCount })}
                            </span>
                          )}
                          {form.settings.shareResponses && (
                            <span
                              className={style.formCardBadge}
                              style={{
                                background: "var(--status-info-bg)",
                                color: "var(--status-info-text)",
                              }}
                            >
                              {t("sheet.list.sharedBadge")}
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
                        title={t("sheet.view.table")}
                        aria-label={
                          (form.unreadResponseCount ?? 0) > 0
                            ? t("sheet.view.tableUnread", { n: form.unreadResponseCount })
                            : t("sheet.view.table")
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
                        title={t("sheet.view.doc")}
                        aria-label={t("sheet.view.doc")}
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
                          title={t("sheet.view.timetable")}
                          aria-label={t("sheet.view.timetable")}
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
                          title={t("sheet.view.aiChat")}
                          aria-label={t("sheet.view.aiChat")}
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
                          title={t("sheet.copyLink")}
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
    const userLabel = t("sheet.summary.submitted", { n: stats.respondentCount });
    const filtered =
      stats.rowCount !== stats.totalRowCount
        ? t("sheet.summary.ofTotal", { n: stats.totalRespondentCount })
        : "";
    const rowExtra =
      stats.rowCount !== stats.respondentCount
        ? t(stats.rowCount === 1 ? "sheet.summary.rowsOne" : "sheet.summary.rowsMany", { n: stats.rowCount })
        : "";
    return userLabel + filtered + rowExtra;
  };

  /** 응답으로 세는 줄: 빈 예약 자리(#2624)와 값을 넣지 않은 「행 추가」(#2615)를 뺀다 */
  const isResponse = (row: TAltSheetRow) => !isOpenSlot(selectedForm, row) && !isBlankAddedRow(row);
  const responseRows = filteredRows.filter(isResponse);
  const allResponseRows = rows.filter(isResponse);

  const submissionSummary = !needsFullRows
    ? approvalStats
      ? approvalSubmissionSummary(approvalStats)
      : t("sheet.loading")
    : isLoading
    ? t("sheet.loading")
    : (() => {
        const openSlots = filteredRows.filter((row) => isOpenSlot(selectedForm, row)).length; // 빈 예약 자리는 응답으로 세지 않는다(#2624)
        const uniqueUsers = countRespondents(responseRows);
        const totalUniqueUsers = countRespondents(allResponseRows);
        const userLabel = t("sheet.summary.submitted", { n: uniqueUsers });
        const filtered =
          filteredRows.length !== rows.length
            ? t("sheet.summary.ofTotal", { n: totalUniqueUsers })
            : "";
        const rowExtra =
          responseRows.length !== uniqueUsers
            ? t(responseRows.length === 1 ? "sheet.summary.rowsOne" : "sheet.summary.rowsMany", { n: responseRows.length })
            : "";
        return userLabel + filtered + rowExtra + (openSlots ? t("sheet.summary.openSlots", { n: openSlots }) : "");
      })();

  /** 「출력」이 있는 활동의 응답 한 장. 고치는 동안은 답으로 보인다 */
  const outputPaper = (row: TAltSheetRow, onPreview?: typeof setPreviewFile) =>
    selectedForm?.output && (
      <ActivityOutputView output={selectedForm.output} fields={selectedForm.fields} data={row.data} submitter={nameOrSlot(row)} submitterClass={row._respondentClass} submittedAt={row._submittedAt} onPreview={onPreview} />
    );
  const outputView = pickedOutput?.form === selectedFormId ? pickedOutput.view : defaultOutputView(selectedForm, !!canManageSelected);
  const showsOutput = !!selectedForm?.output && outputView === "document" && editingRowId !== currentDocRow?._id;

  /** 응답 하나를 양식 모양으로. 문서 보기와 시트 옆 칸이 함께 쓴다. */
  const renderDocument = () => (
    <div className={style.docViewSingle}>
      {filteredRows.length === 0 || !currentDocRow ? (
        <div className={style.sheetEmpty}>
          {filteredRows.length ? t("sheet.doc.loading") : t("sheet.doc.none")}
        </div>
      ) : (
        <>
          <div
            className={`${style.reviewNav} ${style.noPrint} ${NO_PRINT_CLASS}`}
          >
            <button
              type="button"
              className={style.reviewNavBtn}
              disabled={docIndex <= 0}
              onClick={() => confirmLeaveDoc() && setDocIndex((i) => Math.max(0, i - 1))}
              title={t("renderer.nav.prevResponse")}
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
              onClick={() => confirmLeaveDoc() && setDocIndex((i) => Math.min(filteredRows.length - 1, i + 1))}
              title={t("renderer.nav.nextResponse")}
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
                {selectedForm?.title || t("sheet.list.title")}
              </div>
            )}
            <div className={style.docViewCardHeader}>
              <div>
                {showRespondentCol && (
                  <>
                    <span style={{ fontWeight: 600 }}>
                      {nameOrSlot(currentDocRow)}
                    </span>
                    {rowLoginId(currentDocRow) && (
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
                  flexWrap: "wrap",
                  gap: "8px",
                  alignItems: "center",
                }}
              >
                {showOccurrenceCol && <span className={style.docViewOccurrence}>{occurrenceOf(currentDocRow)}</span>}
                {showSubmittedAtCol && (
                  <span
                    style={{
                      fontSize: "12px",
                      color: "var(--text-color-2)",
                    }}
                  >
                    {currentDocRow._submittedAt
                      ? formatDateTimeWithWeekday(currentDocRow._submittedAt)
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
                        ariaLabel={t("renderer.action.reuse")}
                      >
                        {t("renderer.action.reuseShort")}
                      </Button>
                    )}
                  {canEditRowDoc(currentDocRow) &&
                    editingRowId !== currentDocRow._id && (
                      <Button
                        type="ghost"
                        onClick={() => handleDocEditStart(currentDocRow)}
                        style={{ padding: "2px 8px", fontSize: "12px" }}
                      >
                        {t("renderer.action.editShort")}
                      </Button>
                    )}
                  {editingRowId === currentDocRow._id && (
                    <>
                      <Button
                        type="ghost"
                        onClick={handleDocEditSave}
                        style={{ padding: "2px 8px", fontSize: "12px" }}
                      >
                        {t("builder.action.save")}
                      </Button>
                      <Button
                        type="ghost"
                        onClick={() => setEditingRowId(null)}
                        style={{ padding: "2px 8px", fontSize: "12px" }}
                      >
                        {t("renderer.action.cancel")}
                      </Button>
                    </>
                  )}
                  {selectedForm && canManageSelected && editingRowId !== currentDocRow._id && (
                    <RecordButton form={selectedForm} row={currentDocRow} loadAll={() => rowLoader.fullRowsFor(filteredRows)} />
                  )}
                  {canDeleteRowDoc(currentDocRow) && (
                    <Button
                      type="ghost"
                      onClick={() => requestDeleteRow(currentDocRow)}
                      style={{
                        padding: "2px 8px",
                        fontSize: "12px",
                        color: "var(--status-error-text)",
                      }}
                    >
                      {t("renderer.action.delete")}
                    </Button>
                  )}
                </span>
              </div>
            </div>

            {selectedForm?.output && editingRowId !== currentDocRow._id && (
              <OutputBar view={outputView} onView={(view) => setPickedOutput({ form: selectedFormId, view })} paperRef={outputRef} title={selectedForm.title} />
            )}
            {showsOutput && (
              <div className={outputStyle.desk} ref={outputRef}>
                {outputPaper(currentDocRow, setPreviewFile)}
              </div>
            )}
            {quizGrading.header}

            {!showsOutput && contentFields.map((field) => {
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
                        {t("sheet.col.owner")}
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
                  {editingRowId !== currentDocRow._id && quizGrading.fieldScore(field)}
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

            <OrphanAnswers fields={selectedForm?.fields || []} data={currentDocRow.data} />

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
                onRowUpdated={applyRowData}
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
  );

  /** 시트를 쓰지 않는 사람·화면이 보는 표이자, 시트의 인쇄본 */
  const renderTable = () => (
    <div ref={tablePrintRootRef} className={style.sheetTableWrap}>
      {showFormTitle && (
        <div className={style.printTitle}>
          {selectedForm?.title || t("sheet.list.title")}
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
          {showOccurrenceCol && <col className={style.colSubmitted} />}
          {showSubmittedAtCol && <col className={style.colSubmitted} />}
          <col className={style.colAction} />
        </colgroup>
        <thead>
          <tr>
            <th className={style.rowNumCell}>#</th>
            {showRespondentCol && <th>{t("sheet.col.respondent")}</th>}
            {visibleFields.map((f) => (
              <th key={f._id}>
                {f.label}
                {f.permission === "owner" && (
                  <span className={style.sheetColOwnerBadge}>
                    {t("sheet.col.owner")}
                  </span>
                )}
              </th>
            ))}
            {isQuiz && <th>{t("sheet.col.score")}</th>}
            {isAssessment && <th>{t("sheet.col.assessment")}</th>}
            {showOccurrenceCol && <th>{t("sheet.col.occurrence")}</th>}
            {showSubmittedAtCol && <th>{t("sheet.col.submittedAt")}</th>}
            <th className={style.actionCell} />
          </tr>
        </thead>
        <tbody>
        {filteredRows.slice(0, growing.shown).map((row, index) => (
          <tr key={row._id}>
            <td className={style.rowNumCell}>{index + 1}</td>
            {showRespondentCol && (
            <td
              className={style.cellPreviewable}
              onClick={(e) => {
                const name = row._respondentName || "";
                const id = rowLoginId(row)
                  ? ` (${row._respondentId})`
                  : "";
                openCellPreview(
                  e.currentTarget,
                  `${name}${id}`.trim()
                );
              }}
            >
              {row._respondentName || (isOpenSlot(selectedForm, row) ? t("sheet.openSlot") : "")}
              {rowLoginId(row) && (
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
                canEdit && !isFixedCell(field);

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
                      <SheetCellInput field={field} className={style.cellInput} value={editValue} onChange={setEditValue} onBlur={handleCellSave} onKeyDown={handleCellKeyDown} />
                    )
                  ) : (
                    displayValue || ""
                  )}
                </td>
              );
            })}
            {isQuiz && (
              <td>
                {quizScoreCell(row.data)}
              </td>
            )}
            {isAssessment && (
              <td>{assessmentStatusOf(row) || "-"}</td>
            )}
            {showOccurrenceCol && <td>{occurrenceOf(row)}</td>}
            {showSubmittedAtCol && (
            <td>
              {row._submittedAt
                ? formatDateTimeWithWeekday(row._submittedAt)
                : "-"}
            </td>
            )}
            <td className={style.actionCell}>
              {canDeleteRowDoc(row) && (
                <button
                  className={style.removeBtn}
                  onClick={() => requestDeleteRow(row)}
                  title={t("renderer.action.delete")}
                >
                  ×
                </button>
              )}
            </td>
          </tr>
        ))}
        {growing.shown < filteredRows.length && <tr ref={growing.endRef} aria-hidden />}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className={`${style.sheetContainer} ${frame.frame}`}>
      <div className={frame.header}>
        <button
          type="button"
          className={`${style.backBtn} ${style.sheetBackBtn} ${style.noPrint} ${NO_PRINT_CLASS}`}
          title={t("sheet.header.list")}
          onClick={() => {
            if (!confirmLeaveView()) return;
            setSelectedFormId(""); setRows([]);
            setHiddenColumns(new Set());
            setSortConfig(null);
            setDocKeyword("");
            setTextFilters({});
            setDateFilters({});
            exit();
          }}
        >
          <Svg type="chevronLeft" width="20px" height="20px" />
          <span className={style.modernOnly}>{t("builder.header.backLabel")}</span>
        </button>
        <div className={frame.titleWrap}>
          <span className={frame.title}>
            {selectedForm?.title || t("sheet.list.title")}
          </span>
          <span className={frame.count}>{submissionSummary}</span>
        </div>
        {/* 보기마다 달라지는 단추는 보기 전환의 왼쪽에 둔다. 오른쪽은 늘 같아 보기 전환이 움직이지 않는다. */}
        <div className={`${frame.actions} ${style.noPrint} ${NO_PRINT_CLASS}`}>
          {canManageSelected && selectedForm?.settings?.directInputMode && viewMode === "table" && ( // 직접 입력은 「행 추가」를 위에 바로(#2635)
            <button type="button" className={style.formCardIconBtn} title={t("sheet.addRow")} aria-label={t("sheet.addRow")} onClick={handleAddRow}><Svg type="plus" width="18px" height="18px" /></button>
          )}
          {viewMode !== "aiChat" && (
            <FilterCollapseToggle
              open={sheetFilterOpen}
              onToggle={toggleSheetFilter}
              className={style.formCardIconBtn}
              activeClassName={style.formCardIconBtnActive}
              iconSize="20px"
            />
          )}
        </div>
        <SheetViewTabs
          modes={viewModes}
          value={viewMode}
          onChange={(mode) => confirmLeaveView() && applyViewMode(selectedFormId, mode)}
        />
        <div className={`${frame.actions} ${style.noPrint} ${NO_PRINT_CLASS}`}>
          {viewMode === "approval" ? (
            <button
              type="button"
              className={style.formCardIconBtn}
              title={t("sheet.print.batch")}
              aria-label={t("sheet.print.batch")}
              onClick={() => {
                handleDocBatchPrint();
              }}
            >
              <Svg type="printBatch" width="18px" height="18px" />
            </button>
          ) : (
            <button
              type="button"
              className={style.formCardIconBtn}
              title={t("sheet.print.one")}
              aria-label={t("sheet.print.one")}
              onClick={() => {
                moreMenu.setActive(false);
                handleSheetPrint();
              }}
            >
              <Svg type="print" width="18px" height="18px" />
            </button>
          )}

          {(viewMode !== "approval" || onCopySheetLink) && (
          <div className={style.sheetMenuWrap} ref={moreMenu.RefObject}>
            <button
              type="button"
              className={`${style.formCardIconBtn} ${
                moreMenu.active ? style.formCardIconBtnActive : ""
              }`}
              title={t("sheet.more")}
              aria-label={t("sheet.more")}
              aria-expanded={moreMenu.active}
              aria-haspopup="menu"
              onClick={() => {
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
                    {t("sheet.print.batch")}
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
                    {t("sheet.copyLink")}
                  </button>
                )}
                {canManageSelected &&
                  viewMode !== "timetable" &&
                  viewMode !== "approval" &&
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
                      {t("sheet.addRow")}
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
                      {t("sheet.csv.download")}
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
                      {t("sheet.csv.upload")}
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
        className={`${frame.toolbar} ${style.noPrint} ${NO_PRINT_CLASS}`}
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
          columns={viewMode === "approval" || viewMode === "timetable" ? [] : columnChips} // 결재 보기는 목록 안의 정렬 하나만(#2663), 시간표는 보일 항목을 안에서 고른다(#2615)
          hiddenColumns={hiddenColumns}
          onToggleColumn={toggleColumnVisibility}
          onShowAllColumns={showAllColumns}
          onClearSearchAndSort={clearSearchAndSort}
          hasSearchOrSort={!!docKeyword.trim() || !!sortConfig}
          open={sheetFilterOpen}
          sortSlot={viewMode === "approval" || viewMode === "timetable" || viewMode === "summary" ? undefined : (
            <div className={style.sheetSortControls}>
              <label className={style.sheetSortLabel} htmlFor="sheet-sort-field">
                {t("sheet.sort.label")}
              </label>
              <select
                id="sheet-sort-field"
                className={style.sheetSortSelect}
                value={sortConfig?.fieldId || ""}
                onChange={(e) => handleSortFieldChange(e.target.value)}
              >
                <option value="">{t("sheet.sort.none")}</option>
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
                  sortConfig?.direction === "desc" ? t("sheet.sort.desc") : t("sheet.sort.asc")
                }
                aria-label={
                  sortConfig?.direction === "desc" ? t("sheet.sort.desc") : t("sheet.sort.asc")
                }
                disabled={!sortConfig}
                onClick={toggleSortDirection}
              >
                <Svg type="caretDown" width="16px" height="16px" />
              </button>
            </div>
          )}
        />
      </div>
      )}
      <div className={`${frame.body} ${BODY_CLASS[viewMode] ?? ""}`}>
      {viewMode === "aiChat" && selectedForm ? (
        <SheetAiChatView
          form={selectedForm}
          printRootRef={aiChatPrintRootRef}
          printTitle={
            showFormTitle ? selectedForm.title || t("sheet.fallback.aiChat") : undefined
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
            showFormTitle ? selectedForm.title || t("sheet.fallback.approval") : undefined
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
        <div className={style.sheetEmpty}>{t("sheet.empty")}</div>
      ) : !isLoading && viewMode === "timetable" && selectedForm ? (
        <SheetTimetableView
          formId={selectedFormId}
          rows={filteredRows}
          fields={selectedForm.fields}
          printRootRef={timetablePrintRootRef}
          printTitle={
            showFormTitle ? selectedForm?.title || t("sheet.list.title") : undefined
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
          rows={responseRows}
          allRows={allResponseRows}
          visibleFields={visibleFields}
          canManage={canManageSelected}
          printRootRef={summaryPrintRootRef}
          printTitle={
            showFormTitle ? selectedForm.title || t("sheet.fallback.summary") : undefined
          }
        />
      ) : !isLoading && viewMode === "doc" ? (
        renderDocument()
      ) : !isLoading && sheetOn && selectedForm ? (
        <div className={sheetStyle.split}>
          <RecordSheet
            key={selectedFormId}
            columns={sheetColumns}
            rows={filteredRows}
            lockedText={sheetLockedText}
            save={(changes) => UAltSheetCells(selectedFormId, changes)}
            onCells={applySavedCells}
            onRowsGone={refreshSheetRows}
            activeRowId={currentDocRowId ? String(currentDocRowId) : null}
            onActiveRow={openRowBeside}
            panelOpen={panelOpen}
            onTogglePanel={togglePanel}
            unsavedRef={sheetUnsaved}
            onEngineFail={(error) => {
              console.error("record sheet engine failed", error); // 예전 표로 계속 쓸 수 있다
              setSheetFailed(true);
            }}
          />
          {panelOpen && (
            <aside className={sheetStyle.panel} aria-label={t("sheet.grid.panel")}>
              <div className={sheetStyle.panelActions}>
                <button type="button" className={sheetStyle.iconBtn} title={t("sheet.grid.expand")} aria-label={t("sheet.grid.expand")} onClick={() => confirmLeaveView() && applyViewMode(selectedFormId, "doc")}>
                  <SheetIcon name="expand" />
                </button>
                <button type="button" className={sheetStyle.iconBtn} title={t("sheet.close")} aria-label={t("sheet.close")} onClick={togglePanel}>
                  <SheetIcon name="close" />
                </button>
              </div>
              {renderDocument()}
            </aside>
          )}
        </div>
      ) : !isLoading ? (
        renderTable()
      ) : null}
      </div>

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
              {t("sheet.close")}
            </button>
          </div>
        </div>
      )}

      {deleteTargetRow && (
        <Popup
          title={t("sheet.delete.title")}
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
                {t("renderer.action.cancel")}
              </Button>
              <Button
                type="ghost"
                onClick={handleDeleteConfirm}
                disabled={isDeletingRow}
                style={{ color: "var(--status-error-text)" }}
              >
                {isDeletingRow ? t("builder.delete.deleting") : t("renderer.action.delete")}
              </Button>
            </div>
          }
        >
          <div style={{ padding: "8px 4px", lineHeight: 1.6 }}>
            <UserTextTrans
              t={t}
              i18nKey="sheet.delete.confirm"
              values={{ name: nameOrSlot(deleteTargetRow) }}
              components={{ b: <strong /> }}
            />
            <br />
            {t("sheet.delete.note")}
          </div>
        </Popup>
      )}

      {tablePrintActive && sheetOn && (
        <div className={style.docBatchPrintRoot} aria-hidden>
          {renderTable()}
        </div>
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
              {showFormTitle && !selectedForm?.output && (
                <div className={style.printTitle}>
                  {selectedForm?.title || t("sheet.list.title")}
                  {batchPrintRows.length > 1
                    ? ` (${pageIndex + 1}/${batchPrintRows.length})`
                    : ""}
                </div>
              )}
              {!selectedForm?.output && <div className={style.docViewCardHeader}>
                <div>
                  {showRespondentCol && (
                    <>
                      <span style={{ fontWeight: 600 }}>
                        {nameOrSlot(row)}
                      </span>
                      {rowLoginId(row) && (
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
                {showOccurrenceCol && <span className={style.docViewOccurrence}>{occurrenceOf(row)}</span>}
                {showSubmittedAtCol && (
                  <span
                    style={{
                      fontSize: "12px",
                      color: "var(--text-color-2)",
                    }}
                  >
                    {row._submittedAt
                      ? formatDateTimeWithWeekday(row._submittedAt)
                      : "-"}
                  </span>
                )}
              </div>}

              {isQuiz && <QuizScoreBanner data={row.data} />}

              {outputPaper(row)}
              {!selectedForm?.output && contentFields.map((field) => (
                <div key={field._id} className={style.questionItem}>
                  <div className={fieldLabelPrintClass}>
                    <span className={style.questionLabelText}>
                      {field.label}
                    </span>
                    {field.required && (
                      <span className={style.requiredMark}>*</span>
                    )}
                    {field.permission === "owner" && (
                      <span className={style.docViewOwnerBadge}>{t("sheet.col.owner")}</span>
                    )}
                  </div>
                  <div className={style.docViewValue}>
                    {renderDocFieldValue(row, field, false)}
                  </div>
                </div>
              ))}

              {!selectedForm?.output && approvalFields.map((field) => (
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
          title={aiChatPreview.field.label || t("fieldType.aiChat")}
          closeBtn
          contentScroll
          footer={
            canManageSelected && previewSessionId ? (
              <Button
                type="ghost"
                onClick={() => handleDeleteAiChatSession(previewSessionId)}
                disabled={deletingAiChat}
              >
                {deletingAiChat ? t("sheet.chat.deleting") : t("sheet.chat.delete")}
              </Button>
            ) : undefined
          }
        >
          <FormAiChatAnswer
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
