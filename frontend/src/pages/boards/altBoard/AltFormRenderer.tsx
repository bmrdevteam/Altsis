import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import style from "./altBoard.module.scss";
import { TBoard } from "types/board";
import {
  TAltForm,
  TAltFormField,
  TApprovalPersonGroup,
  TAssessmentData,
  TDisplayCondition,
} from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import useFormResponseGuard from "./useFormResponseGuard";
import { CommitDateInput, DateInputWithOverlay, dateRangeError } from "./CommitDateInput";
import { preRegOptionsFor, withMySlot } from "./preRegOptions";
import { TChatUser } from "types/chat";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useRegisterAlterFormResponse from "hooks/useRegisterAlterFormResponse";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useScrollSpy from "hooks/useScrollSpy";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import { DocumentView, MarkdownEditor, MarkdownWysiwygView } from "components/markdown";
import { quizScoreKey, starKey } from "./pointsKeys";
import {
  formHasCirculationField,
  getApprovalCirculation,
  getApprovalComposeRows,
  getEffectiveApprovalLineSteps,
  getCirculationConfig,
  getRequiredApprovalError,
  isApprovalLocked,
  normalizeApprovalValue,
  TApprovalApprover,
} from "utils/approvalLine";
import {
  approvalPicks,
  buildApprovalFromPicks,
  nestedCirculationUsers,
} from "utils/formResponsePeople";
import { getRequiredResponseCount } from "./activityStatusVisual";
import {
  formatOccurrenceStatusLabel,
  getOpenOccurrences,
  hasSubmittedCurrentOccurrence,
  hasSubmittedOccurrence,
  isWeekdayScheduleEnabled,
  WEEKDAY_LABELS,
} from "./weekdaySchedule";
import FieldRubricPanel, {
  getFieldRubrics,
  selectedLevelsFromDraft,
} from "./FieldRubricPanel";
import AssessmentResultBanner from "./AssessmentResultBanner";
import FilePreviewModal from "./FilePreviewModal";
import ApprovalCirculationPicker, {
  ApprovalUserSearchInput,
  CirculationUserChips,
  approvalCandidatesForForm,
  circulationCandidatesForBoard,
} from "./ApprovalCirculationPicker";
import {
  applyApprovalGroup,
  applyCirculationGroup,
  groupsForFieldKind,
  buildGroupApprovalValue,
} from "utils/formApprovalGroup";
import ApprovalProgressBlock from "./ApprovalProgressBlock";
import TimePicker from "components/timePicker/TimePicker";
import FieldDocResources from "./FieldDocResources";
import SettingsHint from "./SettingsHint";
import { Trans, useTranslation } from "react-i18next";
import { formatDateTimeWithWeekday, intlLocale, weekdayLabel } from "i18n/format";
import { formResponseAlterLabel, formViewAlterLabel, formViewAlterSummary } from "./boardAlterContext";
import LinkAttachModal from "./LinkAttachModal";
import FileAttachCard from "./FileAttachCard";
import LinkPreviewThumb from "./LinkPreviewThumb";
import { TFormFileRef } from "./formFilePreview";
import {
  isFileAnswerFile,
  isFileAnswerLink,
  linkDisplayTitle,
  linkPreviewHostname,
  sanitizeHttpUrl,
  youtubeThumbnailUrl,
} from "./formDocLink";
import {
  copyRowDataForReuse,
  filterReusedPickPeople,
  formatReusedDroppedNotice,
  mergeRowDataForEdit,
  seedComposePickDefaults,
  shouldApplyExternalViewMode,
  TFormViewMode,
} from "./reuseResponseDraft";
import { useImportResponse } from "./useImportResponse";
import RendererCardFoot from "./RendererCardFoot";
import FormAiChatField from "./FormAiChatField";
import OutlineMyResponses, {
  formatMonthDay,
  submittedOutlineLabel,
  TOutlineResponse,
} from "./OutlineMyResponses";
import { isAiChatRequiredMet } from "./formAiChat";
import { isFieldAnswered } from "./formFieldAnswered";
import {
  buildInProgressDraftList,
  canCreateAdditionalDraft,
  canSubmitReviewDraft,
  isDraftSheetRow,
  sortDraftRows,
  sortMyRowsForReview,
  sortSubmittedRows,
} from "./sheetRowDraft";
import {
  clearSavedLocalDrafts,
  formResponseDraftStorageKey,
  hasLocalComposeDraft,
  readFormResponseDraft,
} from "./formResponseLocalDraft";
import { useFormResponseDraft } from "./useFormResponseDraft";
import MultiSelectField from "./MultiSelectField";
import { FormImageAnswerField } from "./FormImageAnswer";
import { FormLocationAnswerField } from "./FormLocationAnswer";
import { isSpecialAnswerFilled } from "./formSpecialAnswer";
import { shownStepLabel } from "utils/approvalStepLabel";
import {
  dupValueFilled,
  freeDupChoiceHint,
  freeDupChoiceItems,
  isFreeDupChoiceField,
  shouldClearFreeDupValue,
  siblingDupFields,
  TFreeDupListState,
} from "./freeDupOptions";
import { getMyAltBoardRole, isFormRespondent } from "./formAccess";

type Props = {
  board: TBoard;
  formId: string;
  onBack: () => void;
  /** URL mode=respond|drafts|responses 로 시작. drafts는 작성으로 연다. */
  initialViewMode?: TFormViewMode;
  /** mode=responses일 때 이 행을 연다. 작성 중이면 해당 초안 칸. */
  initialReviewRowId?: string | null;
  /** standalone에서 URL mode 동기화 */
  onViewModeChange?: (mode: TFormViewMode) => void;
  /** 문서 보기에서 복사해 온 새 응답 초안 */
  initialReuseData?: Record<string, any> | null;
  initialReuseNotice?: string | null;
};

/* ── 시스템 변수 ── */

const getSystemVariableValue = (varId: string): string => {
  const now = new Date();
  switch (varId) {
    case "_system_date":
      return now.toISOString().slice(0, 10); // "YYYY-MM-DD"
    case "_system_time": {
      const h = String(now.getHours()).padStart(2, "0");
      const m = String(now.getMinutes()).padStart(2, "0");
      return `${h}:${m}`;
    }
    case "_system_day":
      return WEEKDAY_LABELS[now.getDay()]; // 저장된 조건 값과 견주는 글자라 화면 언어를 따르지 않는다
    default:
      return "";
  }
};

/* ── 조건부 필드 평가 유틸 ── */

const evaluateCondition = (
  condition: { fieldId: string; operator: string; value: any },
  data: Record<string, any>
): boolean => {
  const fieldValue = condition.fieldId.startsWith("_system_")
    ? getSystemVariableValue(condition.fieldId)
    : data[condition.fieldId];
  switch (condition.operator) {
    case "equals":
      return String(fieldValue ?? "") === String(condition.value ?? "");
    case "notEquals":
      return String(fieldValue ?? "") !== String(condition.value ?? "");
    case "contains":
      return String(fieldValue ?? "").includes(String(condition.value ?? ""));
    case "before": // 아직 고르지 않은 날짜는 앞뒤가 없다(#2586). 서버 services/altForms.js와 같은 규칙
      return String(fieldValue ?? "") !== "" && String(fieldValue) < String(condition.value ?? "");
    case "after":
      return String(fieldValue ?? "") !== "" && String(fieldValue) > String(condition.value ?? "");
    case "isEmpty":
      return (
        fieldValue === undefined ||
        fieldValue === null ||
        fieldValue === "" ||
        (Array.isArray(fieldValue) && fieldValue.length === 0)
      );
    case "isNotEmpty":
      return !(
        fieldValue === undefined ||
        fieldValue === null ||
        fieldValue === "" ||
        (Array.isArray(fieldValue) && fieldValue.length === 0)
      );
    default:
      return true;
  }
};

const isFieldVisible = (
  field: TAltFormField,
  data: Record<string, any>
): boolean => {
  const dc = field.displayCondition;
  if (!dc?.enabled || !dc.conditions.length) return true;

  if (dc.logic === "or") {
    return dc.conditions.some((c) => evaluateCondition(c, data));
  }
  return dc.conditions.every((c) => evaluateCondition(c, data));
};

/** 새/빈 응답의 docResponse 템플릿과 지정 기본 인원만 채운다 (기존 값은 유지). */
const pickCandidateIdsFromForm = (
  form: TAltForm | null | undefined,
  board: TBoard
) => {
  return {
    approvalCandidateIds: approvalCandidatesForForm(
      form,
      board,
      board.circulationCandidates
    )
      .map((u) => u.userId)
      .filter(Boolean),
    circulationCandidateIds: circulationCandidatesForBoard(board)
      .map((u) => u.userId)
      .filter(Boolean),
  };
};

const withFormFieldDefaults = (
  fields: TAltFormField[],
  existing: Record<string, any> = {},
  board: TBoard,
  form?: TAltForm | null
) => {
  const next = { ...existing };
  for (const field of fields) {
    if (field.type !== "docResponse") continue;
    if (next[field._id] === undefined || next[field._id] === null) {
      next[field._id] = field.content ?? "";
    }
  }
  return seedComposePickDefaults(next, fields, pickCandidateIdsFromForm(form, board));
};

const RailIcon = ({ icon, size = 22 }: { icon: string; size?: number }) => (
  <span
    className="material-symbols-outlined"
    style={{ fontSize: size, lineHeight: 1 }}
    aria-hidden
  >
    {icon}
  </span>
);

const AltFormRenderer = ({
  board,
  formId,
  onBack,
  initialViewMode = "compose",
  initialReviewRowId,
  onViewModeChange,
  initialReuseData,
  initialReuseNotice,
}: Props) => {
  const { t } = useTranslation("forms");
  const { AltFormAPI, AltSheetRowAPI, ChatAPI, FileAPI, PostAPI } = useAPIv2();
  const { currentSchool, currentRegistration, currentUser, currentSeason } =
    useAuth();
  const isModernStyle = useTheme().designStyle === "modern";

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

  const [form, setForm] = useState<TAltForm | null>(null);
  const [myRows, setMyRows] = useState<TAltSheetRow[]>([]);
  const [myRow, setMyRow] = useState<TAltSheetRow | null>(null);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [viewMode, setViewMode] = useState<TFormViewMode>("compose");
  const [editingSubmitted, setEditingSubmitted] = useState(false);
  const [composeDirty, setComposeDirty] = useState(false);
  // 「새로 작성」을 한 번 누르면 켜지고, 5초 안에 한 번 더 누르면 브라우저 초안을 지운다(#860).
  const [resetArmed, setResetArmed] = useState(false);
  useEffect(() => {
    if (!resetArmed) return;
    const timer = window.setTimeout(() => setResetArmed(false), 5000);
    return () => window.clearTimeout(timer);
  }, [resetArmed]);
  const [data, setData] = useState<Record<string, any>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [reuseDroppedNotice, setReuseDroppedNotice] = useState<string | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // 두 번 빠르게 눌러도 한 번만 보낸다 (상태는 다음 그리기까지 늦게 바뀜)
  const submitLockRef = useRef(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [previewFile, setPreviewFile] = useState<TFormFileRef | null>(null);

  // counter 필드용 현재 카운트
  const [counterCounts, setCounterCounts] = useState<Record<string, number>>(
    {}
  );

  // file 필드용
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [uploadingFields, setUploadingFields] = useState<
    Record<string, boolean>
  >({});
  const [fileLinkFieldId, setFileLinkFieldId] = useState<string | null>(null);
  const [selectedOccurrenceKey, setSelectedOccurrenceKey] = useState("");

  // link 필드용 OG 메타데이터 로딩
  const [fetchingOg, setFetchingOg] = useState<Record<string, boolean>>({});
  const ogFetchTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>(
    {}
  );

  // userSelect / approval 용 사용자 검색
  const [userSearchQuery, setUserSearchQuery] = useState<
    Record<string, string>
  >({});
  const [userSearchResults, setUserSearchResults] = useState<
    Record<string, TChatUser[]>
  >({});

  // 사전등록 모드용 가용 조합
  const [availableCombinations, setAvailableCombinations] = useState<
    { values: Record<string, any>; availableCount: number }[]
  >([]);
  const [freeDupLists, setFreeDupLists] = useState<
    Record<string, TFreeDupListState>
  >({});
  /** 재사용·수정 등 내부 전환 직후, URL initialViewMode가 따라올 때까지 덮어쓰지 않음 */
  const skipNextExternalViewMode = useRef(false);

  const applyFieldDefaults = (
    fields: TAltFormField[],
    existing: Record<string, any> = {}
  ) => {
    const { data: next, dropped } = withFormFieldDefaults(
      fields,
      existing,
      board,
      form
    );
    if (dropped.length) {
      setReuseDroppedNotice(formatReusedDroppedNotice(dropped));
    }
    return next;
  };

  useEffect(() => {
    Promise.all([
      AltFormAPI.RAltForm({ params: { _id: formId } }),
      AltSheetRowAPI.RAltSheetRowMy({ query: { form: formId } }),
    ])
      .then(([{ form: loadedForm }, { rows }]) => {
        setForm(loadedForm);
        const loadedRows = rows || [];
        setMyRows(loadedRows);
        const drafts = sortDraftRows(loadedRows);
        const submitted = sortSubmittedRows(loadedRows);
        const canReviewSubmitted =
          loadedForm.settings.showOwnResponse !== false &&
          submitted.length > 0;
        const startInReview =
          initialViewMode === "review" && canReviewSubmitted;
        const submittedIdx = initialReviewRowId
          ? Math.max(
              0,
              submitted.findIndex(
                (r) => String(r._id) === String(initialReviewRowId)
              )
            )
          : 0;
        const target = getRequiredResponseCount(loadedForm);
        const quotaReached =
          target != null && submitted.length >= target;
        const cannotWrite =
          (loadedForm.settings.allowMultipleResponses && quotaReached) ||
          (!loadedForm.settings.allowMultipleResponses &&
            submitted.length > 0);

        if (initialReuseData) {
          setEditingSubmitted(false);
          setReviewIndex(0);
          setMyRow(null);
          setIsSubmitted(false);
          setComposeDirty(true);
          setErrors({});
          setViewMode("compose");
          setData(applyFieldDefaults(loadedForm.fields, initialReuseData));
          if (initialReuseNotice) setReuseDroppedNotice(initialReuseNotice);
        } else if (startInReview || (cannotWrite && canReviewSubmitted)) {
          const row = submitted[submittedIdx] || submitted[0];
          setReviewIndex(submittedIdx);
          setViewMode("review");
          setMyRow(null);
          setIsSubmitted(false);
          setData(applyFieldDefaults(loadedForm.fields, row?.data || {}));
        } else {
          const writeItems = buildInProgressDraftList(loadedRows);
          let writeIdx = 0;
          if (initialReviewRowId) {
            const di = drafts.findIndex(
              (r) => String(r._id) === String(initialReviewRowId)
            );
            if (di >= 0) writeIdx = di + 1;
          }
          const item = writeItems[writeIdx] || writeItems[0];
          setViewMode("compose");
          setReviewIndex(writeIdx);
          setIsSubmitted(false);
          if (item.kind === "local") {
            const local = currentUser?._id
              ? readFormResponseDraft(
                  formResponseDraftStorageKey(
                    currentUser._id,
                    loadedForm._id,
                    "new"
                  )
                )
              : null;
            setMyRow(null);
            setData(
              applyFieldDefaults(loadedForm.fields, local?.data || {})
            );
          } else {
            setMyRow(item.row);
            setData(
              applyFieldDefaults(loadedForm.fields, item.row.data || {})
            );
          }
        }

        refreshCounterCounts(loadedForm); // counter 필드 카운트 로드

        // 사전등록 가용 조합 로드
        const preRegFields = loadedForm.fields.filter(
          (f: TAltFormField) =>
            f.duplicateCheck?.enabled &&
            f.duplicateCheck.mode === "preRegistration"
        );
        if (preRegFields.length > 0) {
          AltSheetRowAPI.RAltSheetRowAvailableCombinations({
            query: { form: loadedForm._id },
          })
            .then(({ combinations }: any) => {
              setAvailableCombinations(combinations || []);
            })
            .catch(() => {});
        }

        setIsLoading(false);
      })
      .catch((err) => {
        ALERT_ERROR(err);
        onBack();
      });
  }, [formId]);

  // 사용자 검색 디바운스
  const searchUsers = useCallback(
    async (fieldId: string, query: string) => {
      if (!query.trim()) {
        setUserSearchResults((prev) => ({ ...prev, [fieldId]: [] }));
        return;
      }
      try {
        const { users } = await ChatAPI.RChatUsers({
          query: {
            q: query,
            sid: currentSchool?.school || undefined,
          },
        });
        setUserSearchResults((prev) => ({ ...prev, [fieldId]: users }));
      } catch {
        /* ignore */
      }
    },
    [currentSchool?.school]
  );

  useEffect(() => {
    const timers: NodeJS.Timeout[] = [];
    for (const [fieldId, query] of Object.entries(userSearchQuery)) {
      const timer = setTimeout(() => searchUsers(fieldId, query), 300);
      timers.push(timer);
    }
    return () => timers.forEach(clearTimeout);
  }, [userSearchQuery, searchUsers]);

  // 응답 화면: 문서(content) + 응답자 필드를 순서대로
  const respondentFields = useMemo(
    () =>
      form?.fields.filter(
        (f) =>
          isFieldVisible(f, data) &&
          (f.type === "content" || f.permission === "respondent")
      ) || [],
    [form, data]
  );

  // 새 디자인 목차: 스크롤에 맞춰 지금 보이는 질문을 강조
  const questionIds = useMemo(
    () =>
      respondentFields.filter((f) => f.type !== "content").map((f) => f._id),
    [respondentFields]
  );
  const [spyQuestionId, spyToQuestion] = useScrollSpy({
    ids: questionIds,
    attr: "data-question-id",
    enabled: isModernStyle,
  });

  const visibleOwnerFields = useMemo(
    () =>
      form?.fields.filter(
        (f) =>
          f.type !== "content" &&
          f.permission === "owner" &&
          (f.visibleToRespondent || form.settings.showOwnerFields) &&
          isFieldVisible(f, data)
      ) || [],
    [form, data]
  );

  const draftRows = useMemo(() => sortDraftRows(myRows), [myRows]);
  const submittedRows = useMemo(() => sortSubmittedRows(myRows), [myRows]);
  const hasLocalNew =
    !!currentUser?._id &&
    !!form &&
    hasLocalComposeDraft(currentUser._id, form._id);
  const inProgressItems = useMemo(
    () => buildInProgressDraftList(myRows),
    [myRows]
  );
  const isComposeMode = viewMode === "compose";
  const isReviewMode = viewMode === "review";
  const listRows = isReviewMode ? submittedRows : [];
  const activeInProgress = isComposeMode
    ? inProgressItems[reviewIndex] ?? inProgressItems[0] ?? null
    : null;
  const isLocalDraftItem = activeInProgress?.kind === "local";
  const isServerDraftSlot = activeInProgress?.kind === "row";
  const showLocalBanner = isComposeMode && isLocalDraftItem;
  const hasLocalBannerContent = hasLocalNew || composeDirty;
  const activeRow = isComposeMode
    ? isServerDraftSlot
      ? activeInProgress.row
      : myRow
    : listRows[reviewIndex] ?? null;
  const activeIsDraft = isDraftSheetRow(activeRow);
  const responseGuard = useFormResponseGuard({
    isLoading,
    editing: isComposeMode || editingSubmitted,
    fields: form?.fields,
    resetKey: `${viewMode}:${editingSubmitted}:${myRow?._id || ""}`,
  });

  const canShowSubmitted =
    form?.settings.showOwnResponse !== false && submittedRows.length > 0;

  const readLocalNewData = () => {
    if (!currentUser?._id || !form) return {};
    return (
      readFormResponseDraft(
        formResponseDraftStorageKey(currentUser._id, form._id, "new")
      )?.data || {}
    );
  };

  const openWriteSlot = (index: number, rows = myRows, asked = false) => {
    if (!form || (!asked && !responseGuard.confirmLeave())) return; // 다른 응답을 열기 전에 고친 것을 묻는다(#2622). rows: 방금 저장한 목록
    const items = buildInProgressDraftList(rows);
    const idx = Math.min(Math.max(0, index), items.length - 1);
    const item = items[idx] || { kind: "local" as const };
    skipNextExternalViewMode.current = true;
    setEditingSubmitted(false);
    setReviewIndex(idx);
    setIsSubmitted(false);
    setErrors({});
    setReuseDroppedNotice(null);
    setComposeDirty(false);
    if (item.kind === "local") {
      setMyRow(null);
      setData(applyFieldDefaults(form.fields, readLocalNewData()));
    } else {
      setMyRow(item.row);
      setData(applyFieldDefaults(form.fields, item.row.data || {}));
    }
    setViewMode("compose");
    onViewModeChange?.("compose");
  };

  const startCompose = () => openWriteSlot(0);

  const openReview = (index: number) => {
    if (!form || !canShowSubmitted || !submittedRows.length || !responseGuard.confirmLeave()) return;
    const idx = Math.min(Math.max(0, index), submittedRows.length - 1);
    const row = submittedRows[idx];
    skipNextExternalViewMode.current = true;
    setEditingSubmitted(false);
    setReviewIndex(idx);
    setMyRow(null);
    setIsSubmitted(false);
    setErrors({});
    setReuseDroppedNotice(null);
    if (row) {
      setData(applyFieldDefaults(form.fields, row.data || {}));
    }
    setViewMode("review");
    onViewModeChange?.("review");
  };

  const switchViewMode = (mode: TFormViewMode) => {
    if (!form) return;
    if (mode === "compose" || mode === "drafts") {
      startCompose();
      return;
    }
    if (mode === viewMode) return;
    openReview(0);
  };

  useEffect(() => {
    if (!form) return;
    const { apply, nextSkip } = shouldApplyExternalViewMode({
      skipInternal: skipNextExternalViewMode.current,
      internalMode: viewMode,
      externalMode: initialViewMode,
    });
    skipNextExternalViewMode.current = nextSkip;
    if (apply) switchViewMode(initialViewMode);
    // 부모 URL/딥링크만 따라감. 재사용·수정 초안은 skip이 모드가 맞을 때까지 유지.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialViewMode, viewMode]);

  const goListRow = (nextIndex: number) => {
    if (isComposeMode) {
      if (nextIndex < 0 || nextIndex >= inProgressItems.length) return;
      openWriteSlot(nextIndex);
      return;
    }
    if (!form || nextIndex < 0 || nextIndex >= listRows.length) return;
    if (isReviewMode) {
      openReview(nextIndex);
      return;
    }
    setReviewIndex(nextIndex);
    const row = listRows[nextIndex];
    setErrors({});
    setData(applyFieldDefaults(form.fields, row.data || {}));
  };

  /** 양식에서 삭제된 필드의 제출값 (스키마에 없는 data 키) */
  const orphanResponses = useMemo(() => {
    const rowForOrphans =
      isReviewMode || isServerDraftSlot ? activeRow : myRow;
    if (
      (!isSubmitted && !isReviewMode && !isServerDraftSlot) ||
      !rowForOrphans?.data ||
      !form
    )
      return [];
    const fieldIds = new Set(form.fields.map((f) => f._id));
    return Object.entries(rowForOrphans.data).filter(([key, val]) => {
      if (!key || key.startsWith("_")) return false;
      if (fieldIds.has(key)) return false;
      if (val === undefined || val === null || val === "") return false;
      return true;
    });
  }, [isSubmitted, isReviewMode, isServerDraftSlot, activeRow, myRow, form]);

  const formatOrphanValue = (val: any): string => {
    if (typeof val === "string") return val;
    if (typeof val === "number" || typeof val === "boolean") return String(val);
    if (Array.isArray(val)) {
      return val
        .map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v)))
        .join(", ");
    }
    if (typeof val === "object") {
      if (val.url) return String(val.url);
      if (val.userName) return String(val.userName);
      try {
        return JSON.stringify(val, null, 2);
      } catch {
        return String(val);
      }
    }
    return String(val);
  };

  const isClosed =
    form?.settings.closeAt && new Date(form.settings.closeAt) < new Date();
  const isNotOpen =
    form?.settings.openAt && new Date(form.settings.openAt) > new Date();

  const nowForSchedule = new Date();
  const weekdayOn = form ? isWeekdayScheduleEnabled(form) : false;
  const openOccurrences =
    form && weekdayOn ? getOpenOccurrences(form, nowForSchedule) : [];
  const outsideWeekdayPeriod = weekdayOn && openOccurrences.length === 0;
  const submittedThisOccurrence =
    weekdayOn &&
    !!form &&
    hasSubmittedCurrentOccurrence(form, submittedRows, nowForSchedule);
  const unsubmittedOpenOccurrences = form
    ? openOccurrences.filter(
        (occ) => !hasSubmittedOccurrence(form, submittedRows, occ)
      )
    : [];
  const unsubmittedOpenKeys = unsubmittedOpenOccurrences
    .map((occ) => occ.key)
    .join(",");

  useEffect(() => {
    if (!unsubmittedOpenKeys) {
      setSelectedOccurrenceKey("");
      return;
    }
    const keys = unsubmittedOpenKeys.split(",");
    setSelectedOccurrenceKey((prev) =>
      keys.includes(prev) ? prev : keys[0]
    );
  }, [unsubmittedOpenKeys]);

  const schoolRole = currentRegistration?.role || null;
  const myRole = getMyAltBoardRole(board, currentUser, schoolRole);
  const canRespondAsMember = !!(
    form &&
    isFormRespondent(
      form,
      currentUser,
      myRole,
      schoolRole,
      board.school || board.schoolId
    )
  );

  const canSubmit =
    canRespondAsMember && !form?.settings.directInputMode && // 직접 입력은 응답을 받지 않는다(#2635)
    !isClosed &&
    !isNotOpen &&
    !outsideWeekdayPeriod &&
    !submittedThisOccurrence;
  const windowOpen =
    !isClosed && !isNotOpen && !outsideWeekdayPeriod;
  const requiredTarget = getRequiredResponseCount(form);
  const multipleQuotaReached =
    requiredTarget != null && submittedRows.length >= requiredTarget;
  const canComposeMultiple =
    !!form?.settings.allowMultipleResponses &&
    canSubmit &&
    !multipleQuotaReached;
  const editingDraftRow = !!(myRow && isDraftSheetRow(myRow));
  const canShowSaveDraft =
    !isSubmitted &&
    canSubmit &&
    !form?.settings.directInputMode &&
    (isServerDraftSlot ||
      editingDraftRow ||
      canCreateAdditionalDraft(
        form,
        submittedRows.length,
        draftRows.length
      ));
  const canResubmit =
    isComposeMode &&
    !!form?.settings.allowResubmit &&
    isSubmitted &&
    !!myRow &&
    !editingDraftRow &&
    windowOpen &&
    !isApprovalLocked(myRow, form?.fields);
  const submitLabel = (() => {
    const base = isSubmitted ? t("renderer.submit.resubmit") : t("renderer.submit.base");
    if (requiredTarget == null || !canComposeMultiple) return base;
    return `${base} (${submittedRows.length}/${requiredTarget})`;
  })();
  const canShowSubmit =
    (!isSubmitted &&
      canSubmit &&
      (isServerDraftSlot ||
        !form?.settings.allowMultipleResponses ||
        canComposeMultiple)) ||
    (isSubmitted && (canResubmit || editingSubmitted));
  const actionsInBanner = showLocalBanner || isServerDraftSlot;
  const reviewLockRow = submittedRows[reviewIndex] || myRow;
  const reviewApprovalLocked = isApprovalLocked(reviewLockRow, form?.fields);
  const canEditReviewRow =
    isReviewMode &&
    !editingSubmitted &&
    windowOpen &&
    submittedRows.length > 0 &&
    !!form?.settings.allowResubmit &&
    !reviewApprovalLocked;

  const dupFields = useMemo(
    () => form?.fields.filter((field) => field.duplicateCheck?.enabled) ?? [],
    [form]
  );
  const freeDupEditable = form
    ? isComposeMode
      ? canSubmit
      : isReviewMode
        ? editingSubmitted
        : isSubmitted
          ? canResubmit
          : canSubmit
    : false;
  const freeDupQueryKey = useMemo(() => {
    return dupFields
      .filter((field) => isFreeDupChoiceField(field, dupFields))
      .map((field) => {
        const values: Record<string, unknown> = {};
        for (const sibling of siblingDupFields(field, dupFields)) {
          values[sibling._id] = data[sibling._id];
        }
        return `${field._id}:${JSON.stringify(values)}`;
      })
      .join("|");
  }, [dupFields, data]);
  const freeDupExcludeRowId =
    freeDupEditable && activeRow && !isDraftSheetRow(activeRow)
      ? String(activeRow._id)
      : "";
  const formDataRef = useRef(data);
  formDataRef.current = data;

  useEffect(() => {
    if (!form || !freeDupEditable) return;
    const choiceFields = dupFields.filter((field) =>
      isFreeDupChoiceField(field, dupFields)
    );
    if (choiceFields.length === 0) return;

    let cancelled = false;
    const currentData = formDataRef.current;
    const nextLists: Record<string, TFreeDupListState> = {};
    const requests: {
      field: TAltFormField;
      values: Record<string, unknown>;
    }[] = [];

    for (const field of choiceFields) {
      const siblings = siblingDupFields(field, dupFields);
      const missing = siblings.some(
        (sibling) => !dupValueFilled(currentData[sibling._id])
      );
      if (missing) {
        nextLists[field._id] = {
          ready: false,
          options: [],
          failed: false,
          settled: true,
        };
        continue;
      }
      const values: Record<string, unknown> = {};
      for (const sibling of siblings) {
        values[sibling._id] = currentData[sibling._id];
      }
      requests.push({ field, values });
      nextLists[field._id] = {
        ready: false,
        options: [],
        failed: false,
        settled: false,
      };
    }
    setFreeDupLists((prev) => ({ ...prev, ...nextLists }));

    const timer = window.setTimeout(() => {
      if (cancelled || requests.length === 0) return;
      Promise.all(
        requests.map(async ({ field, values }) => {
          try {
            const result = await AltSheetRowAPI.RAltSheetRowAvailableOptions({
              query: {
                form: form._id,
                field: field._id,
                values: JSON.stringify(values),
                ...(freeDupExcludeRowId
                  ? { excludeRow: freeDupExcludeRowId }
                  : {}),
              },
            });
            return {
              fieldId: field._id,
              ready: result.ready,
              options: result.options,
              failed: false,
              settled: true,
            };
          } catch {
            return {
              fieldId: field._id,
              ready: false,
              options: [] as string[],
              failed: true,
              settled: true,
            };
          }
        })
      ).then((results) => {
        if (cancelled) return;
        setFreeDupLists((prev) => {
          const next = { ...prev };
          for (const result of results) {
            next[result.fieldId] = {
              ready: result.ready,
              options: result.options,
              failed: result.failed,
              settled: true,
            };
          }
          return next;
        });
      });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // formDataRef로 최신 응답값을 읽고, 중복 검사 값이 바뀔 때만 다시 조회한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form?._id, freeDupEditable, freeDupQueryKey, freeDupExcludeRowId, dupFields]);

  useEffect(() => {
    if (!freeDupEditable) return;
    const choiceFields = dupFields.filter((field) =>
      isFreeDupChoiceField(field, dupFields)
    );
    const idsToClear = choiceFields
      .filter((field) =>
        shouldClearFreeDupValue(
          field,
          dupFields,
          formDataRef.current,
          freeDupLists[field._id]
        )
      )
      .map((field) => field._id);
    if (idsToClear.length === 0) return;
    setData((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const id of idsToClear) {
        if (next[id] != null && next[id] !== "") {
          next[id] = "";
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    setErrors((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const id of idsToClear) {
        if (next[id]) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [freeDupEditable, freeDupLists, dupFields]);

  const reuseCurrentResponse = () => {
    if (!form || !isReviewMode || !canComposeMultiple) return;
    const row = submittedRows[reviewIndex];
    if (!row) return;
    const copied = copyRowDataForReuse(row.data, form.fields);
    const { data: filtered, dropped } = filterReusedPickPeople(
      copied,
      form.fields,
      pickCandidateIdsFromForm(form, board)
    );
    skipNextExternalViewMode.current = true;
    setEditingSubmitted(false);
    setReviewIndex(0);
    setData(applyFieldDefaults(form.fields, filtered));
    setMyRow(null);
    setIsSubmitted(false);
    setComposeDirty(true);
    setErrors({});
    setReuseDroppedNotice(formatReusedDroppedNotice(dropped));
    setViewMode("compose");
    onViewModeChange?.("compose");
  };

  const editCurrentResponse = () => {
    if (!form || !isReviewMode) return;
    const row = submittedRows[reviewIndex];
    if (!row || !form.settings.allowResubmit) return;
    if (isApprovalLocked(row, form.fields)) return;
    skipNextExternalViewMode.current = true;
    setReuseDroppedNotice(null);
    setEditingSubmitted(true);
    setMyRow(row);
    setData(
      applyFieldDefaults(
        form.fields,
        mergeRowDataForEdit(row.data, data)
      )
    );
    setIsSubmitted(true);
    setErrors({});
    setViewMode("review");
    onViewModeChange?.("review");
  };

  const importer = useImportResponse(form, data, setData, setComposeDirty);
  const localDraftKey =
    currentUser?._id &&
    form &&
    (isComposeMode || editingSubmitted)
      ? formResponseDraftStorageKey(
          currentUser._id,
          form._id,
          myRow?._id || "new"
        )
      : null;
  const { lastSavedAt } = useFormResponseDraft({
    enabled:
      ((isLocalDraftItem && composeDirty) ||
        isServerDraftSlot ||
        editingSubmitted) &&
      !isLoading &&
      !!form &&
      !isSubmitting &&
      !isSavingDraft &&
      !(isComposeMode && isSubmitted && !canResubmit),
    storageKey: localDraftKey,
    data,
  });

  const reuseNoticeFieldId = useMemo(() => {
    if (!reuseDroppedNotice || !form) return null;
    return (
      form.fields.find(
        (f) => f.type === "approval" || f.type === "circulation"
      )?._id || null
    );
  }, [reuseDroppedNotice, form]);

  const hasSubmittedViewRow = isReviewMode
    ? !!activeRow && !activeIsDraft
    : isComposeMode && isSubmitted;

  // 퀴즈 결과 가시성
  const quizScoreVisible = useMemo(() => {
    if (!form?.settings.quizMode) return false;
    if (!hasSubmittedViewRow) return false;
    const reveal = form.settings.quizSettings?.scoreReveal;
    if (reveal === "immediately") return true;
    if (reveal === "afterDeadline") return !!isClosed;
    return false;
  }, [form, hasSubmittedViewRow, isClosed]);

  const quizAnswerVisible = useMemo(() => {
    if (!form?.settings.quizMode) return false;
    if (!hasSubmittedViewRow) return false;
    const reveal = form.settings.quizSettings?.answerReveal;
    if (reveal === "immediately") return true;
    if (reveal === "afterDeadline") return !!isClosed;
    return false;
  }, [form, hasSubmittedViewRow, isClosed]);

  const assessmentFinalized = useMemo(() => {
    if (!form?.settings.assessmentMode) return false;
    if (!hasSubmittedViewRow || !activeRow) return false;
    return activeRow.data?._assessment?.final?.status === "finalized";
  }, [form, hasSubmittedViewRow, activeRow]);

  const assessmentPending = useMemo(() => {
    if (!form?.settings.assessmentMode) return false;
    if (!hasSubmittedViewRow || !activeRow) return false;
    return activeRow.data?._assessment?.final?.status !== "finalized";
  }, [form, hasSubmittedViewRow, activeRow]);

  const setValue = (fieldId: string, value: any) => {
    if (isComposeMode) setComposeDirty(true);
    responseGuard.noteChange(fieldId);
    setData((prev) => ({ ...prev, [fieldId]: value }));
    if (errors[fieldId]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      });
    }
  };

  const alterUserCandidates = useMemo(() => {
    const map = new Map<
      string,
      { user: string; userId: string; userName: string }
    >();
    for (const u of [
      ...(board.members?.users || []),
      ...(board.writers?.users || []),
    ]) {
      if (!u?.userId) continue;
      map.set(String(u.userId), {
        user: String(u.user),
        userId: u.userId,
        userName: u.userName || u.userId,
      });
    }
    return Array.from(map.values());
  }, [board.members?.users, board.writers?.users]);

  const alterEnabled =
    !isLoading &&
    !!form &&
    (isComposeMode || editingSubmitted) &&
    canSubmit &&
    (!isSubmitted || canResubmit || canComposeMultiple || isServerDraftSlot);

  useRegisterAlterFormResponse({
    enabled: alterEnabled,
    label: formResponseAlterLabel(board.name, form?.title, !!form),
    boardId: board._id,
    boardName: board.name,
    formId: form?._id || formId,
    formTitle: form?.title,
    fields: respondentFields,
    data,
    setValue,
    userCandidates: alterUserCandidates,
    // 결재·회람 칸은 화면의 결재 칸과 같은 후보에서 고른다(#868 #829).
    getPeopleContext: () => ({
      approvalCandidates: approvalCandidatesForForm(form, board, board.circulationCandidates),
      circulationCandidates: circulationCandidatesForBoard(board),
      nestedCirculation: !formHasCirculationField(form?.fields),
    }),
  });

  // 응답 보기(제출 뒤 화면, ?mode=responses)처럼 응답을 쓰지 않는 때에도 이 활동을 연 화면임을 알린다.
  // 없으면 Alter가 「일반」 화면으로 보고 「이 설문」을 찾지 못했다(#708).
  useRegisterAlterSnapshot({
    enabled: !isLoading && !!form && !alterEnabled,
    pageType: "form-response",
    label: formViewAlterLabel(board.name, form?.title, !!form, isReviewMode),
    boardId: board._id,
    boardName: board.name,
    formId: form?._id || formId,
    getChatSnapshot: () =>
      form
        ? {
            summary: formViewAlterSummary(form.title, isReviewMode, submittedRows.length),
            items: [],
            totalCount: submittedRows.length,
          }
        : null,
  });

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    for (const field of form?.fields || []) {
      if (field.type === "content") continue;
      if (field.permission !== "respondent") continue;
      if (!isFieldVisible(field, data)) continue;

      const value = data[field._id];

      if (field.type === "docResponse") {
        const template = (field.content ?? "").trim();
        const answer = String(value ?? field.content ?? "").trim();
        if (field.required && !answer) {
          newErrors[field._id] = t("renderer.error.required");
          continue;
        }
        if (field.required && template && answer === template) {
          newErrors[field._id] = t("renderer.error.template");
          continue;
        }
      } else if (field.type === "aiChat") {
        if (field.required && !isAiChatRequiredMet(value)) {
          newErrors[field._id] = t("renderer.error.aiChat");
        }
        continue;
      } else if (field.type === "approval") {
        if (field.required) {
          const msg = getRequiredApprovalError(field, value);
          if (msg) newErrors[field._id] = msg;
        }
        continue;
      } else if (field.type === "circulation") {
        const cfg = getCirculationConfig(field);
        if (cfg.mode === "fixed") continue;
        if (field.required) {
          const list = Array.isArray(value) ? value : [];
          if (!list.some((u: { userId?: string }) => u?.userId)) {
            newErrors[field._id] = t("renderer.error.circulation");
          }
        }
        continue;
      } else if (field.required) {
        if (field.type === "file") {
          const hasAttachment =
            Array.isArray(value) &&
            value.some(
              (item) => isFileAnswerFile(item) || isFileAnswerLink(item)
            );
          if (!hasAttachment) {
            newErrors[field._id] = t("renderer.error.attach");
            continue;
          }
        } else if (field.type === "link") {
          if (!value || !value.url || !value.url.trim()) {
            newErrors[field._id] = t("renderer.error.link");
            continue;
          }
        } else if (isSpecialAnswerFilled(field.type, value) === false) {
          newErrors[field._id] =
            field.type === "signature"
              ? t("renderer.error.signature")
              : field.type === "drawing"
                ? t("renderer.error.drawing")
                : t("renderer.error.location");
          continue;
        } else if (Array.isArray(value) && value.length === 0) {
          newErrors[field._id] = t("renderer.error.required");
          continue;
        } else if (value === undefined || value === null || value === "") {
          newErrors[field._id] = t("renderer.error.required");
          continue;
        }
      }
      if (
        field.type === "userSelect" &&
        field.required &&
        !data[field._id]?.userId
      ) {
        newErrors[field._id] = t("renderer.error.user");
      }
      // 날짜 필드 제한 검증
      if (field.type === "date" && value) {
        const v = field.validation;
        if (v?.minDate && value < v.minDate) {
          newErrors[field._id] = t("renderer.error.minDate", { date: v.minDate });
        } else if (v?.maxDate && value > v.maxDate) {
          newErrors[field._id] = t("renderer.error.maxDate", { date: v.maxDate });
        } else if (v?.allowedDays && v.allowedDays.length < 7) {
          const day = new Date(value + "T00:00:00").getDay();
          if (!v.allowedDays.includes(day)) {
            newErrors[field._id] = t("renderer.error.dayNotAllowed");
          }
        }
        // 시간 윈도우 검증
        if (v?.availableFrom && v?.availableUntil) {
          const now = new Date();
          const nowMs = now.getTime();
          const [fH, fM] = v.availableFrom.split(":").map(Number);
          const [uH, uM] = v.availableUntil.split(":").map(Number);
          const fDays: number = v.availableFromDays ?? 1;
          const uDays: number = v.availableUntilDays ?? 0;

          const candidate = new Date(value + "T00:00:00");
          const winStart = new Date(candidate);
          winStart.setDate(winStart.getDate() - fDays);
          winStart.setHours(fH, fM, 0, 0);
          const winEnd = new Date(candidate);
          winEnd.setDate(winEnd.getDate() + uDays);
          winEnd.setHours(uH, uM, 0, 0);

          if (nowMs < winStart.getTime() || nowMs > winEnd.getTime()) {
            newErrors[field._id] = t("renderer.error.dateWindow");
          }
        }
      }
    }
    setErrors(newErrors);
    // 빠진 칸이 화면 밖이면 단추가 고장 난 것처럼 보였다: 첫 빈 칸으로 가고 몇 개인지 알린다(#2651)
    const missed = (form?.fields || []).filter((field) => newErrors[field._id]);
    if (missed.length) { goQuestion(missed[0]._id); window.alert(t("renderer.error.checkCount", { n: missed.length })); }
    return !missed.length;
  };

  const enterReviewForSubmittedRow = (
    mergedRows: TAltSheetRow[],
    submittedRow: TAltSheetRow,
    fallbackData?: Record<string, any>
  ) => {
    if (!form) return;
    const nextSubmitted = sortSubmittedRows(mergedRows);
    const idx = nextSubmitted.findIndex((r) => r._id === submittedRow._id);
    setMyRows(mergedRows);
    setData(
      applyFieldDefaults(
        form.fields,
        submittedRow.data || fallbackData || {}
      )
    );
    setReviewIndex(idx >= 0 ? idx : 0);
    setEditingSubmitted(false);
    setMyRow(null);
    setIsSubmitted(false);
    skipNextExternalViewMode.current = true;
    setViewMode("review");
    onViewModeChange?.("review");
  };

  const refreshCounterCounts = (target: TAltForm | null) => {
    const counterFields = (target?.fields || []).filter((f) => f.type === "counter");
    if (!target || counterFields.length === 0) return;
    AltSheetRowAPI.RAltSheetRowCount({ query: { form: target._id } })
      .then(({ count }: { count: number }) => setCounterCounts(Object.fromEntries(counterFields.map((cf) => [cf._id, count]))))
      .catch(() => {});
  };

  const handleSubmit = async () => {
    if (!form || submitLockRef.current) return;
    const targetRow =
      isComposeMode || editingSubmitted ? myRow : activeRow;
    if (isServerDraftSlot && targetRow) {
      if (
        !canSubmitReviewDraft(targetRow, {
          canSubmit,
          allowMultipleResponses: !!form.settings.allowMultipleResponses,
          quotaReached: multipleQuotaReached,
        })
      ) {
        return;
      }
    } else if (isComposeMode && !targetRow) {
      if (
        !canSubmit ||
        (form.settings.allowMultipleResponses && multipleQuotaReached)
      ) {
        return;
      }
    }
    if (!validate()) return;

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const submitData = applyFieldDefaults(form.fields, data);
      const editingDraft = !!(targetRow && isDraftSheetRow(targetRow));
      const editingSubmitted = !!(
        targetRow &&
        !isDraftSheetRow(targetRow) &&
        form.settings.allowResubmit
      );
      const editingExisting = editingDraft || editingSubmitted;
      const saved = await responseGuard.save(
        editingExisting ? targetRow : null,
        (extra) =>
          AltSheetRowAPI.CAltSheetRow({
            data: {
              form: form._id,
              data: submitData,
              ...(editingExisting && targetRow ? { row: targetRow._id } : {}),
              ...(!editingExisting && selectedOccurrenceKey
                ? { weekdayOccurrenceKey: selectedOccurrenceKey }
                : {}),
              ...extra,
            },
          })
      );
      if (!saved) return;
      const { row } = saved;
      clearSavedLocalDrafts(currentUser?._id, form._id, [targetRow?._id, row._id]);

      if (editingExisting) {
        const merged = myRows.some((r) => r._id === row._id)
          ? myRows.map((r) => (r._id === row._id ? row : r))
          : [row, ...myRows];
        enterReviewForSubmittedRow(merged, row, submitData);
        alert(
          editingDraft
            ? form.settings.assessmentMode
              ? t("renderer.alert.assignSubmitted")
              : t("renderer.alert.submitted")
            : form.settings.assessmentMode
              ? t("renderer.alert.assignEdited")
              : t("renderer.alert.edited")
        );
      } else {
        enterReviewForSubmittedRow(
          form.settings.allowMultipleResponses ? [row, ...myRows] : [row],
          row,
          submitData
        );
        if (form.settings.allowMultipleResponses) {
          alert(
            form.settings.assessmentMode
              ? t("renderer.alert.assignSubmitted")
              : t("renderer.alert.submitted")
          );
        }
      }
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
      refreshCounterCounts(form); // 내거나 거절된 뒤 남은 자리를 다시 읽는다(#2625)
    }
  };

  // madeRow: 챗봇이 방금 만든 임시 저장 응답. 쓰던 답을 그 응답에 담고 쓰는 자리를 옮긴다(#2702).
  const saveDraft = async (madeRow?: TAltSheetRow, dataNow = data) => {
    if (!form) return;
    setIsSavingDraft(true);
    try {
      const saveData = applyFieldDefaults(form.fields, dataNow);
      const draftRow = madeRow || (myRow && isDraftSheetRow(myRow) ? myRow : null);
      const saved = await responseGuard.save(draftRow, (extra) =>
        AltSheetRowAPI.CAltSheetRowDraft({
          data: {
            form: form._id,
            data: saveData,
            ...(draftRow ? { row: draftRow._id } : {}),
            ...(!draftRow && selectedOccurrenceKey
              ? { weekdayOccurrenceKey: selectedOccurrenceKey }
              : {}),
            ...extra,
          },
        })
      );
      if (!saved) return;
      const { row } = saved;
      clearSavedLocalDrafts(currentUser?._id, form._id, [row._id]);
      const merged = myRows.some((r) => r._id === row._id)
        ? myRows.map((r) => (r._id === row._id ? row : r))
        : [row, ...myRows];
      setMyRows(merged);
      openWriteSlot(Math.max(0, buildInProgressDraftList(merged).findIndex((it) => it.kind === "row" && it.row._id === row._id)), merged, true); // 방금 저장한 응답을 그대로 연다(#2622)
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleSaveDraft = () => saveDraft();

  const handleWithdraw = async () => {
    if (!form) return;
    if (isComposeMode && isLocalDraftItem) {
      // 브라우저에만 있는 초안을 지우는 일이라, 브라우저 확인 창 대신 버튼을 한 번 더 누르게 한다.
      // 확인 창을 띄우지 못하거나 바로 닫는 환경에서는 「새로 작성」이 아무 일도 하지 않았다(#860).
      if (!resetArmed) {
        setResetArmed(true);
        return;
      }
      setResetArmed(false);
      clearSavedLocalDrafts(currentUser?._id, form._id, []);
      setComposeDirty(false);
      setMyRow(null);
      setReviewIndex(0);
      setData(applyFieldDefaults(form.fields));
      return;
    }
    const row = isServerDraftSlot
      ? activeInProgress.row
      : isReviewMode
        ? submittedRows[reviewIndex] || myRow
        : myRow;
    if (!row) return;
    const isDraft = isDraftSheetRow(row);
    if (!isDraft && !form.settings.allowResubmit) return;
    if (!isDraft && isApprovalLocked(row, form.fields)) return;
    if (!window.confirm(isDraft ? t("renderer.confirm.deleteDraft") : t("renderer.confirm.deleteResponse")))
      return;

    try {
      await AltSheetRowAPI.DAltSheetRow({ params: { _id: row._id } });
      const nextRows = myRows.filter((r) => r._id !== row._id);
      setMyRows(nextRows);
      setMyRow(null);
      setIsSubmitted(false);
      setEditingSubmitted(false);
      const nextSubmitted = sortSubmittedRows(nextRows);
      if (isDraft) {
        setReviewIndex(0);
        setData(applyFieldDefaults(form.fields, readLocalNewData()));
        skipNextExternalViewMode.current = true;
        setViewMode("compose");
        onViewModeChange?.("compose");
      } else if (!isDraft && nextSubmitted.length > 0) {
        const nextIdx = Math.min(reviewIndex, nextSubmitted.length - 1);
        setReviewIndex(nextIdx);
        setData(
          applyFieldDefaults(form.fields, nextSubmitted[nextIdx].data || {})
        );
        skipNextExternalViewMode.current = true;
        setViewMode("review");
        onViewModeChange?.("review");
      } else {
        setReviewIndex(0);
        setData(applyFieldDefaults(form.fields));
        skipNextExternalViewMode.current = true;
        setViewMode("compose");
        onViewModeChange?.("compose");
      }
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  /* ── 필드별 퀴즈 결과 마크 ── */
  const getQuizMark = (field: TAltFormField) => {
    if (!quizAnswerVisible || !activeRow) return null;
    const fieldResults = activeRow.data?._quiz_fieldResults;
    if (!fieldResults) return null;
    const isCorrect = fieldResults[field._id];
    if (isCorrect === undefined) return null;
    return isCorrect;
  };

  /* ── 사전등록 모드: 특정 필드의 가용 옵션 ── */
  const getPreRegOptions = (field: TAltFormField): string[] => {
    if (!field.duplicateCheck?.enabled || field.duplicateCheck.mode !== "preRegistration") return field.options || [];

    const dupIds = (form?.fields || []).filter((f) => f.duplicateCheck?.enabled).map((f) => f._id); // 남은 자리와 내가 잡은 자리(#2624 #2684)
    return preRegOptionsFor(field._id, withMySlot(availableCombinations, dupIds, activeRow?._respondent ? (activeRow.data as Record<string, unknown>) : null), data as Record<string, unknown>);
  };

  const renderFreeDupChoice = (
    field: TAltFormField,
    value: unknown,
    kind: "select" | "radio",
    disabled: boolean
  ) => {
    const state = freeDupLists[field._id];
    const values = data as Record<string, unknown>;
    const hint = freeDupChoiceHint(field, dupFields, values, state);
    const items = freeDupChoiceItems(field, dupFields, values, state);
    const hintId = hint ? `dup-hint-${field._id}` : undefined;
    const selected =
      typeof value === "string" &&
      items.some((item) => item.value === value && !item.disabled)
        ? value
        : "";

    if (kind === "select") {
      return (
        <div>
          <select
            className={style.selectInput}
            value={selected}
            aria-describedby={hintId}
            onChange={(e) => setValue(field._id, e.target.value)}
            disabled={disabled}
          >
            <option value="">{t("renderer.input.select")}</option>
            {items.map((item) => (
              <option key={item.value} value={item.value} disabled={item.disabled}>
                {item.label}
              </option>
            ))}
          </select>
          {hint ? (
            <div id={hintId} className={style.fieldHint}>
              {hint}
            </div>
          ) : null}
        </div>
      );
    }

    return (
      <div role="group" aria-describedby={hintId}>
        {items.map((item) => (
          <label
            key={item.value}
            className={`${style.choiceOption} ${
              item.disabled ? style.choiceOptionDisabled : ""
            }`}
          >
            <input
              type="radio"
              name={`field-${field._id}`}
              value={item.value}
              checked={selected === item.value}
              onChange={() => setValue(field._id, item.value)}
              disabled={disabled || item.disabled}
            />
            {item.label}
          </label>
        ))}
        {hint ? (
          <div id={hintId} className={style.fieldHint}>
            {hint}
          </div>
        ) : null}
      </div>
    );
  };

  /* ── 필드 렌더 ── */
  const renderField = (field: TAltFormField, disabled: boolean) => {
    const value = data[field._id] ?? "";

    switch (field.type) {
      case "text":
        return (
          <input
            className={style.textInput}
            value={value}
            onChange={(e) => setValue(field._id, e.target.value)}
            placeholder={t("renderer.input.answer")}
            disabled={disabled}
          />
        );

      case "textarea":
        return (
          <textarea
            className={style.textArea}
            value={value}
            onChange={(e) => setValue(field._id, e.target.value)}
            placeholder={t("renderer.input.answer")}
            disabled={disabled}
          />
        );

      case "aiChat":
        return (
          <FormAiChatField
            form={form ?? undefined}
            formId={form?._id || formId}
            field={field}
            value={data[field._id]}
            seasonId={currentSeason?._id}
            rowId={myRow?._id}
            disabled={disabled}
            assessmentMode={!!form?.settings?.assessmentMode}
            onBeforeSend={
              form?.settings?.assessmentMode && !disabled
                ? async () => {
                    const currentForm = form;
                    const saveData = applyFieldDefaults(
                      currentForm.fields,
                      data
                    );
                    const { row } = await AltSheetRowAPI.CAltSheetRowDraft({
                      data: {
                        form: currentForm._id,
                        data: saveData,
                        ...(myRow && isDraftSheetRow(myRow)
                          ? { row: myRow._id }
                          : {}),
                        ...(!(myRow && isDraftSheetRow(myRow)) &&
                        selectedOccurrenceKey
                          ? { weekdayOccurrenceKey: selectedOccurrenceKey }
                          : {}),
                      },
                    });
                    setMyRow(row);
                    setMyRows((prev) => {
                      const merged = prev.some((r) => r._id === row._id)
                        ? prev.map((r) => (r._id === row._id ? row : r))
                        : [row, ...prev];
                      return sortMyRowsForReview(merged);
                    });
                    return row._id;
                  }
                : undefined
            }
            onChange={(summary) => setValue(field._id, summary)}
            onRowReady={(row) => {
              setMyRow(row);
              setMyRows((prev) => sortMyRowsForReview(prev.some((r) => r._id === row._id) ? prev.map((r) => (r._id === row._id ? row : r)) : [row, ...prev]));
              const next = row.data?.[field._id];
              if (next) setValue(field._id, next);
              if (!isServerDraftSlot && isDraftSheetRow(row)) void saveDraft(row, next ? { ...data, [field._id]: next } : data); // 「새 응답」에서 만든 대화를 응답과 잇는다(#2702)
            }}
            onPreview={setPreviewFile}
          />
        );

      case "docResponse": {
        const docValue = data[field._id] ?? field.content ?? "";
        const resources = (
          <FieldDocResources
            attachments={field.attachments}
            links={field.links}
            onPreview={setPreviewFile}
          />
        );
        if (disabled) {
          return (
            <div className={style.contentFieldBody}>
              <MarkdownWysiwygView content={docValue} />
              {resources}
            </div>
          );
        }
        return (
          <div className={style.docResponseField}>
            <MarkdownEditor
              value={docValue}
              onChange={(md) => setValue(field._id, md)}
              onUserEdit={responseGuard.noteUserEdit}
              placeholder={t("renderer.input.template")}
              minHeight="220px"
              onImageUpload={handleEditorImageUpload}
            />
            {resources}
          </div>
        );
      }

      case "number":
        return (
          <input
            className={style.textInput}
            type="number"
            value={value}
            onChange={(e) => setValue(field._id, e.target.value)}
            disabled={disabled}
          />
        );

      case "date": {
        const v = field.validation || {};
        const allowedDays: number[] | undefined = v.allowedDays;
        const availableFrom: string = v.availableFrom || "";
        const availableUntil: string = v.availableUntil || "";
        const fromDays: number = v.availableFromDays ?? 1;
        const untilDays: number = v.availableUntilDays ?? 0;
        const hasTimeWindow = !!(availableFrom && availableUntil);

        // 시간 윈도우: 현재 시각으로 선택 가능한 날짜 목록 계산
        const getSelectableDates = (): string[] => {
          if (!hasTimeWindow) return [];
          const now = new Date();
          const nowMs = now.getTime();
          const toDateStr = (d: Date) => {
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, "0");
            const dd = String(d.getDate()).padStart(2, "0");
            return `${y}-${m}-${dd}`;
          };
          const [fH, fM] = availableFrom.split(":").map(Number);
          const [uH, uM] = availableUntil.split(":").map(Number);
          const results: string[] = [];

          // 고를 수 있는 날은 오늘에서 뒤로 끝 날 수+1, 앞으로 시작 날 수+1일 안(#2669: 예전 ±30일 상한)
          for (let offset = -untilDays - 1; offset <= fromDays + 1; offset++) {
            const candidate = new Date(now);
            candidate.setDate(candidate.getDate() + offset);
            candidate.setHours(0, 0, 0, 0);
            const dateStr = toDateStr(candidate);

            // minDate/maxDate 범위 확인
            if (v.minDate && dateStr < v.minDate) continue;
            if (v.maxDate && dateStr > v.maxDate) continue;

            // 윈도우 시작: 대상일 - fromDays 일 at fromTime
            const winStart = new Date(candidate);
            winStart.setDate(winStart.getDate() - fromDays);
            winStart.setHours(fH, fM, 0, 0);

            // 윈도우 종료: 대상일 + untilDays 일 at untilTime
            const winEnd = new Date(candidate);
            winEnd.setDate(winEnd.getDate() + untilDays);
            winEnd.setHours(uH, uM, 0, 0);

            if (nowMs >= winStart.getTime() && nowMs <= winEnd.getTime()) {
              results.push(dateStr);
            }
          }
          return results;
        };

        const selectableDates = hasTimeWindow ? getSelectableDates() : [];
        const selectableSet = new Set(selectableDates);

        // min/max 적용
        let effectiveMin = v.minDate || "";
        let effectiveMax = v.maxDate || "";
        if (hasTimeWindow && selectableDates.length > 0) {
          effectiveMin = selectableDates[0];
          effectiveMax = selectableDates[selectableDates.length - 1];
        }

        const isDateDisabled = hasTimeWindow && selectableDates.length === 0;

        const handleDateChange = (dateStr: string) => {
          const outOfRange = dateStr ? dateRangeError(dateStr, v.minDate, v.maxDate) : null;
          if (outOfRange) return setErrors((p) => ({ ...p, [field._id]: t(outOfRange.key, { date: outOfRange.date }) }));
          if (dateStr && allowedDays && allowedDays.length < 7) {
            const day = new Date(dateStr + "T00:00:00").getDay();
            if (!allowedDays.includes(day)) {
              setErrors((prev) => ({
                ...prev,
                [field._id]: t("renderer.error.dayNotAllowed"),
              }));
              setValue(field._id, "");
              return;
            }
          }
          if (hasTimeWindow && !selectableSet.has(dateStr)) {
            setErrors((prev) => ({
              ...prev,
              [field._id]: t("renderer.error.dateWindow"),
            }));
            setValue(field._id, "");
            return;
          }
          setErrors((prev) => {
            const next = { ...prev };
            delete next[field._id];
            return next;
          });
          setValue(field._id, dateStr);
        };

        return (
          <div>
            <DateInputWithOverlay
              value={typeof value === "string" ? value : ""}
              min={effectiveMin}
              max={effectiveMax}
              disabled={disabled || isDateDisabled}
              onChange={handleDateChange}
            />
            {allowedDays && allowedDays.length < 7 && (
              <div style={{ fontSize: "11px", color: "var(--text-color-2)", marginTop: "2px" }}>
                {t("renderer.date.daysOnly", {
                  days: [0, 1, 2, 3, 4, 5, 6].filter((i) => allowedDays.includes(i)).map(weekdayLabel).join(", "),
                })}
              </div>
            )}
            {hasTimeWindow && (
              <div style={{ fontSize: "11px", color: isDateDisabled ? "var(--status-error)" : "var(--text-color-2)", marginTop: "2px" }}>
                {isDateDisabled
                  ? t("renderer.date.none")
                  : t("renderer.date.selectable", { dates: selectableDates.join(", ") })}
              </div>
            )}
          </div>
        );
      }

      case "multiDate": {
        const mv = field.validation || {};
        const mAllowedDays: number[] | undefined = mv.allowedDays;
        const mAvailFrom: string = mv.availableFrom || "";
        const mAvailUntil: string = mv.availableUntil || "";
        const mFromDays: number = mv.availableFromDays ?? 1;
        const mUntilDays: number = mv.availableUntilDays ?? 0;
        const mHasWindow = !!(mAvailFrom && mAvailUntil);

        const selected: string[] = Array.isArray(value) ? value : [];

        // 시간 윈도우 선택 가능 날짜 계산 (date case와 동일 로직)
        const mSelectableSet = new Set<string>();
        if (mHasWindow) {
          const now = new Date();
          const nowMs = now.getTime();
          const [fH, fM] = mAvailFrom.split(":").map(Number);
          const [uH, uM] = mAvailUntil.split(":").map(Number);
          for (let off = -mUntilDays - 1; off <= mFromDays + 1; off++) {
            const c = new Date(now);
            c.setDate(c.getDate() + off);
            c.setHours(0, 0, 0, 0);
            const y = c.getFullYear();
            const mo = String(c.getMonth() + 1).padStart(2, "0");
            const dd = String(c.getDate()).padStart(2, "0");
            const ds = `${y}-${mo}-${dd}`;
            if (mv.minDate && ds < mv.minDate) continue;
            if (mv.maxDate && ds > mv.maxDate) continue;
            const ws = new Date(c);
            ws.setDate(ws.getDate() - mFromDays);
            ws.setHours(fH, fM, 0, 0);
            const we = new Date(c);
            we.setDate(we.getDate() + mUntilDays);
            we.setHours(uH, uM, 0, 0);
            if (nowMs >= ws.getTime() && nowMs <= we.getTime()) mSelectableSet.add(ds);
          }
        }

        const handleAddDate = (dateStr: string) => {
          if (!dateStr || selected.includes(dateStr)) return;
          const outOfRange = dateRangeError(dateStr, mv.minDate, mv.maxDate); // 시작·끝 밖은 넣을 때 그 칸에 알린다(#2623)
          if (outOfRange) return setErrors((p) => ({ ...p, [field._id]: t(outOfRange.key, { date: outOfRange.date }) }));
          if (mAllowedDays && mAllowedDays.length < 7) {
            const day = new Date(dateStr + "T00:00:00").getDay();
            if (!mAllowedDays.includes(day)) {
              setErrors((p) => ({ ...p, [field._id]: t("renderer.error.dayNotAllowed") }));
              return;
            }
          }
          if (mHasWindow && !mSelectableSet.has(dateStr)) {
            setErrors((p) => ({ ...p, [field._id]: t("renderer.error.dateWindow") }));
            return;
          }
          setErrors((p) => { const n = { ...p }; delete n[field._id]; return n; });
          setValue(field._id, [...selected, dateStr].sort());
        };

        const handleRemoveDate = (dateStr: string) => {
          setValue(field._id, selected.filter((d) => d !== dateStr));
        };

        const mSelectableDates = mHasWindow ? Array.from(mSelectableSet).sort() : [];

        // 요일별 일괄 선택용 날짜 풀 계산
        const dayPool: string[] = (() => {
          if (mHasWindow) return mSelectableDates;
          if (mv.minDate && mv.maxDate) {
            const dates: string[] = [];
            const cur = new Date(mv.minDate + "T00:00:00");
            const end = new Date(mv.maxDate + "T00:00:00");
            while (cur <= end) {
              const y = cur.getFullYear();
              const mo = String(cur.getMonth() + 1).padStart(2, "0");
              const dd = String(cur.getDate()).padStart(2, "0");
              dates.push(`${y}-${mo}-${dd}`);
              cur.setDate(cur.getDate() + 1);
            }
            return dates;
          }
          return [];
        })();

        const DAY_LABELS = [0, 1, 2, 3, 4, 5, 6].map(weekdayLabel);

        const getDatesForDay = (dayIndex: number) =>
          dayPool.filter((d) => new Date(d + "T00:00:00").getDay() === dayIndex);

        const handleToggleDay = (dayIndex: number) => {
          const datesForDay = getDatesForDay(dayIndex);
          if (datesForDay.length === 0) return;
          const allSelected = datesForDay.every((d) => selected.includes(d));
          if (allSelected) {
            const removeSet = new Set(datesForDay);
            setValue(field._id, selected.filter((d) => !removeSet.has(d)));
          } else {
            const merged = Array.from(new Set([...selected, ...datesForDay])).sort();
            setValue(field._id, merged);
          }
        };

        return (
          <div>
            {!disabled && dayPool.length > 0 && (
              <div className={style.dayOfWeekBar}>
                {DAY_LABELS.map((label, i) => {
                  const datesForDay = getDatesForDay(i);
                  const isDayDisabled = datesForDay.length === 0 ||
                    (mAllowedDays && mAllowedDays.length < 7 && !mAllowedDays.includes(i));
                  const allSelected = datesForDay.length > 0 &&
                    datesForDay.every((d) => selected.includes(d));
                  return (
                    <button
                      key={i}
                      type="button"
                      className={`${style.dayOfWeekBtn} ${allSelected ? style.dayOfWeekBtnActive : ""}`}
                      disabled={!!isDayDisabled}
                      onClick={() => handleToggleDay(i)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
            {selected.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "6px" }}>
                {selected.map((d) => (
                  <span
                    key={d}
                    style={{
                      display: "inline-flex", alignItems: "center", gap: "4px",
                      padding: "2px 8px", fontSize: "12px", borderRadius: "12px",
                      background: "var(--background-color-2)", border: "var(--border-default)",
                    }}
                  >
                    {new Date(d + "T00:00:00").toLocaleDateString(intlLocale(), {
                      year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
                    })}
                    {!disabled && (
                      <button
                        type="button" className={style.removeBtn}
                        style={{ fontSize: "12px", padding: 0, lineHeight: 1 }}
                        onClick={() => handleRemoveDate(d)}
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
            {!disabled && (
              <CommitDateInput
                value=""
                clearOnCommit
                min={mv.minDate || (mHasWindow && mSelectableDates.length > 0 ? mSelectableDates[0] : "")}
                max={mv.maxDate || (mHasWindow && mSelectableDates.length > 0 ? mSelectableDates[mSelectableDates.length - 1] : "")}
                disabled={mHasWindow && mSelectableDates.length === 0}
                onCommit={handleAddDate}
              />
            )}
            {mAllowedDays && mAllowedDays.length < 7 && (
              <div style={{ fontSize: "11px", color: "var(--text-color-2)", marginTop: "2px" }}>
                {t("renderer.date.daysOnly", {
                  days: [0, 1, 2, 3, 4, 5, 6].filter((i) => mAllowedDays.includes(i)).map(weekdayLabel).join(", "),
                })}
              </div>
            )}
            {mHasWindow && (
              <div style={{ fontSize: "11px", color: mSelectableDates.length === 0 ? "var(--status-error)" : "var(--text-color-2)", marginTop: "2px" }}>
                {mSelectableDates.length === 0
                  ? t("renderer.date.none")
                  : t("renderer.date.selectable", { dates: mSelectableDates.join(", ") })}
              </div>
            )}
          </div>
        );
      }

      case "time":
        return (
          <TimePicker
            value={typeof value === "string" ? value : ""}
            onChange={(next) => setValue(field._id, next)}
            disabled={disabled}
          />
        );

      case "select": {
        const isPreReg =
          field.duplicateCheck?.enabled &&
          field.duplicateCheck.mode === "preRegistration";
        if (
          !isPreReg &&
          !disabled &&
          isFreeDupChoiceField(field, dupFields)
        ) {
          return renderFreeDupChoice(field, value, "select", disabled);
        }
        const options = isPreReg
          ? getPreRegOptions(field)
          : field.options || [];

        return (
          <select
            className={style.selectInput}
            value={value}
            onChange={(e) => setValue(field._id, e.target.value)}
            disabled={disabled}
          >
            <option value="">{t("renderer.input.select")}</option>
            {options.map((opt, i) => {
              const isUnavailable =
                isPreReg &&
                !availableCombinations.some(
                  (c) =>
                    c.values[field._id] === opt && c.availableCount > 0
                );
              return (
                <option
                  key={i}
                  value={opt}
                  disabled={isUnavailable}
                >
                  {opt}
                  {isUnavailable ? t("renderer.option.closed") : ""}
                </option>
              );
            })}
          </select>
        );
      }

      case "radio": {
        const isPreReg =
          field.duplicateCheck?.enabled &&
          field.duplicateCheck.mode === "preRegistration";
        if (
          !isPreReg &&
          !disabled &&
          isFreeDupChoiceField(field, dupFields)
        ) {
          return renderFreeDupChoice(field, value, "radio", disabled);
        }
        const options = isPreReg
          ? getPreRegOptions(field)
          : field.options || [];

        return (
          <div>
            {options.map((opt, i) => {
              const isUnavailable =
                isPreReg &&
                !availableCombinations.some(
                  (c) =>
                    c.values[field._id] === opt && c.availableCount > 0
                );
              return (
                <label
                  key={i}
                  className={style.choiceOption}
                  style={isUnavailable ? { opacity: 0.5 } : undefined}
                >
                  <input
                    type="radio"
                    name={`field-${field._id}`}
                    value={opt}
                    checked={value === opt}
                    onChange={() => setValue(field._id, opt)}
                    disabled={disabled || isUnavailable}
                  />
                  {opt}
                  {isUnavailable && (
                    <span className={style.closedTag}>{t("renderer.option.closedTag")}</span>
                  )}
                </label>
              );
            })}
          </div>
        );
      }

      case "checkbox":
        return (
          <label className={style.choiceOption}>
            <input
              type="checkbox"
              checked={!!value}
              onChange={(e) => setValue(field._id, e.target.checked)}
              disabled={disabled}
            />
            {field.label}
          </label>
        );

      case "multiSelect": {
        const selected: string[] = Array.isArray(value) ? value : [];
        return (
          <MultiSelectField
            fieldId={field._id}
            options={field.options || []}
            selected={selected}
            disabled={disabled}
            onChange={(next) => setValue(field._id, next)}
          />
        );
      }

      case "rating": {
        const maxStars = field.validation?.maxStars || 5;
        const currentRating = Number(value) || 0;
        return (
          <div className={style.ratingField}>
            <div
              className={`${style.ratingContainer} ${
                disabled ? style.ratingContainerDisabled : ""
              }`}
              role="radiogroup"
              aria-label={field.label || t("renderer.rating.aria")}
            >
              {Array.from({ length: maxStars }, (_, i) => i + 1).map((star) => (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={star === currentRating}
                  aria-label={t(starKey(star), { n: star })}
                  className={`${style.ratingStar} ${
                    star <= currentRating ? style.ratingStarActive : ""
                  }`}
                  onClick={() =>
                    !disabled &&
                    // 같은 별을 다시 누르면 비운다
                    setValue(field._id, star === currentRating ? "" : star)
                  }
                  disabled={disabled}
                  title={t(starKey(star), { n: star })}
                >
                  <span aria-hidden>★</span>
                </button>
              ))}
            </div>
            <span
              className={`${style.ratingValue} ${
                currentRating > 0 ? style.ratingValueOn : ""
              }`}
              aria-live="polite"
            >
              {currentRating > 0
                ? `${currentRating} / ${maxStars}`
                : disabled
                  ? "-"
                  : t("renderer.rating.hint")}
            </span>
          </div>
        );
      }

      case "scale": {
        const min = field.validation?.min ?? 1;
        const max = field.validation?.max ?? 5;
        const minLabel = field.validation?.minLabel || "";
        const maxLabel = field.validation?.maxLabel || "";
        const currentVal = value !== "" ? Number(value) : "";
        const steps =
          max >= min
            ? Array.from({ length: max - min + 1 }, (_, i) => min + i)
            : [];

        return (
          <div className={style.scaleContainer}>
            <div
              className={style.scaleOptions}
              role="radiogroup"
              aria-label={field.label || t("renderer.scale.aria")}
            >
              {steps.map((n) => (
                <label
                  key={n}
                  className={`${style.scaleOption} ${
                    currentVal === n ? style.scaleOptionActive : ""
                  } ${disabled ? style.scaleOptionDisabled : ""}`}
                >
                  <input
                    type="radio"
                    name={`scale-${field._id}`}
                    value={n}
                    checked={currentVal === n}
                    onChange={() => setValue(field._id, n)}
                    disabled={disabled}
                  />
                  <span className={style.scaleNum}>{n}</span>
                </label>
              ))}
            </div>
            {(minLabel || maxLabel) && (
              <div className={style.scaleLabels}>
                <span className={style.scaleMinLabel}>{minLabel}</span>
                <span className={style.scaleMaxLabel}>{maxLabel}</span>
              </div>
            )}
          </div>
        );
      }

      case "counter": {
        const maxCount = field.validation?.maxCount || 0;
        const currentCount = counterCounts[field._id] || 0;
        const isFull = maxCount > 0 && currentCount >= maxCount;
        const ratio = maxCount
          ? Math.min(100, (currentCount / maxCount) * 100)
          : 0;
        return (
          <div
            className={`${style.counterDisplay} ${
              isFull ? style.counterDisplayFull : ""
            }`}
          >
            <div className={style.counterHead}>
              <span className={style.counterNumber}>
                {currentCount}
                <span className={style.counterUnit}>
                  {maxCount > 0 ? t("renderer.counter.unitMax", { max: maxCount }) : t("renderer.counter.unit")}
                </span>
              </span>
              {isFull ? (
                <span className={style.counterClosedBadge}>{t("renderer.counter.closed")}</span>
              ) : maxCount > 0 ? (
                <span className={style.counterRemain}>
                  {t("renderer.counter.remain", { n: maxCount - currentCount })}
                </span>
              ) : null}
            </div>
            {maxCount > 0 && (
              <div
                className={style.counterBar}
                role="progressbar"
                aria-label={t("renderer.counter.aria")}
                aria-valuemin={0}
                aria-valuemax={maxCount}
                aria-valuenow={Math.min(currentCount, maxCount)}
              >
                <div
                  className={style.counterFill}
                  style={{ width: `${ratio}%` }}
                />
              </div>
            )}
          </div>
        );
      }

      case "userSelect": {
        const selectedUser = value as
          | { user: string; userId: string; userName: string }
          | undefined;
        const searchQuery = userSearchQuery[field._id] || "";
        const results = userSearchResults[field._id] || [];

        if (disabled && selectedUser?.userName) {
          return (
            <div className={style.userSelectDisplay}>
              {selectedUser.userName} ({selectedUser.userId})
            </div>
          );
        }

        return (
          <div className={style.userSelectContainer}>
            {selectedUser?.userName ? (
              <div className={style.userSelectSelected}>
                <span>
                  {selectedUser.userName} ({selectedUser.userId})
                </span>
                {!disabled && (
                  <button
                    type="button"
                    className={style.removeBtn}
                    onClick={() => {
                      setValue(field._id, undefined);
                      setUserSearchQuery((p) => ({
                        ...p,
                        [field._id]: "",
                      }));
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            ) : (
              <>
                <input
                  className={style.textInput}
                  placeholder={t("builder.approval.search")}
                  value={searchQuery}
                  onChange={(e) =>
                    setUserSearchQuery((p) => ({
                      ...p,
                      [field._id]: e.target.value,
                    }))
                  }
                  disabled={disabled}
                />
                {results.length > 0 && (
                  <div className={style.userSearchDropdown}>
                    {results.map((u) => (
                      <div
                        key={u._id}
                        className={style.userSearchItem}
                        onClick={() => {
                          setValue(field._id, {
                            user: u._id,
                            userId: u.userId,
                            userName: u.userName,
                          });
                          setUserSearchQuery((p) => ({
                            ...p,
                            [field._id]: "",
                          }));
                          setUserSearchResults((p) => ({
                            ...p,
                            [field._id]: [],
                          }));
                        }}
                      >
                        {u.userName} ({u.userId})
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        );
      }

      case "approval": {
        const lineSteps = getEffectiveApprovalLineSteps(field, value);
        const approvalData = normalizeApprovalValue(value, field);

        // 제출 후·개별 보기: 결재 팝업·기록 문서와 같은 진행 상황
        if ((isSubmitted || isReviewMode) && !editingSubmitted && approvalData) {
          const hasLegacyReason =
            !approvalData.steps.some((s) => s.reason) && !!approvalData.reason;
          const skipped =
            approvalData.steps.length === 0 &&
            approvalData.overallStatus === "approved";
          return (
            <div className={style.approvalStatus}>
              {skipped && (
                <span
                  className={`${style.approvalBadge} ${style.badgeApproved}`}
                >
                  {t("renderer.approval.skip")}
                </span>
              )}
              <ApprovalProgressBlock
                approvalData={approvalData}
                currentStepIndex={approvalData.currentStep}
                legacyReason={
                  hasLegacyReason ? approvalData.reason : undefined
                }
              />
            </div>
          );
        }

        // 제출 전: 고정·지정 단계를 결재선 순서로 표시
        const useNestedCirculation = !formHasCirculationField(form?.fields);
        const circulationDef = useNestedCirculation
          ? getApprovalCirculation(field)
          : { mode: "off" as const, users: [] as TApprovalApprover[] };
        const approvalCandidates = approvalCandidatesForForm(
          form,
          board,
          board.circulationCandidates
        );
        const circulationCandidates = circulationCandidatesForBoard(board);

        const currentPicks: Record<number, any> = approvalPicks(value, lineSteps);
        const currentCirculation = nestedCirculationUsers(field, value, useNestedCirculation);
        const buildValueFromPicks = (picks: Record<number, any>, circulation = currentCirculation) =>
          buildApprovalFromPicks(lineSteps, picks, circulation, {
            lineSource: value?.lineSource,
            nestedCirculation: useNestedCirculation,
          });

        const approverGroups = groupsForFieldKind(
          form?.approvalGroups,
          "approver"
        );
        const applyApproverGroup = (group: TApprovalPersonGroup) => {
          const result = applyApprovalGroup(
            group,
            approvalCandidates.map((u) => u.userId)
          );
          const dropped = result.dropped.map((d) => ({
            ...d,
            role: "approver" as const,
          }));
          setReuseDroppedNotice(formatReusedDroppedNotice(dropped));
          if (!result.applied) return;
          setValue(
            field._id,
            buildGroupApprovalValue(
              result.steps,
              useNestedCirculation ? currentCirculation : []
            )
          );
        };

        const pickSearchUsers = approvalCandidates;

        const circulationBlock =
          circulationDef.mode === "off" ? null : circulationDef.mode ===
            "fixed" ? (
            currentCirculation.length > 0 ? (
              <div className={style.approvalCirculationLine}>
                <span className={style.approvalCirculationLabel}>{t("builder.circulation.title")}</span>
                <CirculationUserChips users={currentCirculation} />
              </div>
            ) : null
          ) : (
            <div>
              <div className={style.approvalPickRow}>
                <span className={style.approvalPickLabel}>{t("builder.circulation.title")}</span>
                <SettingsHint text={t("renderer.approval.pickHint")} />
              </div>
              <ApprovalCirculationPicker
                selected={currentCirculation}
                candidates={circulationCandidates}
                disabled={disabled}
                onChange={(users) =>
                  setValue(field._id, buildValueFromPicks(currentPicks, users))
                }
              />
            </div>
          );

        const composeRows = getApprovalComposeRows(lineSteps, currentPicks);

        return (
          <div className={style.approvalCompose}>
            {reuseNoticeFieldId === field._id && reuseDroppedNotice && (
              <span className={style.approvalFieldHint}>
                {reuseDroppedNotice}
              </span>
            )}
            {approverGroups.length > 0 && !disabled && (
              <div className={style.approvalPickRow}>
                <span className={style.approvalPickLabel}>{t("builder.approval.line")}</span>
                <div className={style.approvalGroupLoad}>
                  <select
                    defaultValue=""
                    aria-label={t("renderer.approval.loadGroupAria")}
                    onChange={(e) => {
                      const id = e.target.value;
                      e.target.value = "";
                      const group = approverGroups.find((g) => g.id === id);
                      if (group) applyApproverGroup(group);
                    }}
                  >
                    <option value="">{t("renderer.approval.loadGroup")}</option>
                    {approverGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            {composeRows.map((row) => {
              if (row.kind === "fixed") {
                return (
                  <div key={row.key} className={style.userSelectContainer}>
                    <div className={style.approvalPickRow}>
                      <span className={style.approvalPickLabel}>
                        {shownStepLabel(row.label)}
                      </span>
                      <SettingsHint text={t("renderer.approval.fixedHint")} />
                    </div>
                    {row.approver?.userName || row.approver?.userId ? (
                      <CirculationUserChips users={[row.approver]} />
                    ) : (
                      <span className={style.approvalFieldHint}>
                        {t("renderer.approval.noFixed")}
                      </span>
                    )}
                  </div>
                );
              }

              const selected = row.selected;
              const pickIndex = row.pickIndex;
              return (
                <div key={row.key} className={style.userSelectContainer}>
                  <div className={style.approvalPickRow}>
                    <span className={style.approvalPickLabel}>
                      {t("renderer.approval.pickApprover", { step: shownStepLabel(row.label) })}
                    </span>
                    <SettingsHint text={t("renderer.approval.pickStepHint")} />
                  </div>
                  {selected?.userName ? (
                    <CirculationUserChips
                      users={[selected]}
                      onRemove={
                        disabled
                          ? undefined
                          : () => {
                              const next = { ...currentPicks };
                              delete next[pickIndex];
                              setValue(field._id, buildValueFromPicks(next));
                            }
                      }
                    />
                  ) : (
                    <>
                      <ApprovalUserSearchInput
                        candidates={pickSearchUsers}
                        disabled={disabled}
                        ariaLabel={t("builder.approval.searchAria", { step: shownStepLabel(row.label) })}
                        onPick={(u) => {
                          const next = {
                            ...currentPicks,
                            [pickIndex]: {
                              user: u.user,
                              userId: u.userId,
                              userName: u.userName,
                            },
                          };
                          setValue(field._id, buildValueFromPicks(next));
                        }}
                      />
                      <span className={style.approvalFieldHint}>{t("renderer.approval.none")}</span>
                    </>
                  )}
                </div>
              );
            })}
            {circulationBlock}
          </div>
        );
      }

      case "circulation": {
        const circDef = getCirculationConfig(field);
        const circulationCandidates = circulationCandidatesForBoard(board);
        const selected: TApprovalApprover[] =
          circDef.mode === "fixed"
            ? circDef.users
            : Array.isArray(value)
              ? value
              : [];

        if ((isSubmitted || isReviewMode) && !editingSubmitted && selected.length > 0) {
          return (
            <div className={style.approvalCirculationLine}>
              <CirculationUserChips users={selected} />
            </div>
          );
        }
        if (circDef.mode === "fixed") {
          return selected.length > 0 ? (
            <div>
              {reuseNoticeFieldId === field._id && reuseDroppedNotice && (
                <span className={style.approvalFieldHint}>
                  {reuseDroppedNotice}
                </span>
              )}
              <div className={style.approvalPickRow}>
                <span className={style.approvalPickLabel}>{t("builder.circulation.title")}</span>
                <SettingsHint text={t("renderer.approval.fixedCircHint")} />
              </div>
              <CirculationUserChips users={selected} />
            </div>
          ) : (
            <span className={style.approvalFieldHint}>{t("renderer.approval.noFixedCirc")}</span>
          );
        }
        if (circDef.mode === "off") {
          return null;
        }
        return (
          <div>
            {reuseNoticeFieldId === field._id && reuseDroppedNotice && (
              <span className={style.approvalFieldHint}>
                {reuseDroppedNotice}
              </span>
            )}
            <div className={style.approvalPickRow}>
              <span className={style.approvalPickLabel}>{t("builder.circulation.title")}</span>
              <SettingsHint text={t("renderer.approval.pickHint")} />
              {(() => {
                const circGroups = groupsForFieldKind(
                  form?.approvalGroups,
                  "circulation"
                );
                return circGroups.length > 0 && !disabled ? (
                  <div className={style.approvalGroupLoad}>
                    <select
                      defaultValue=""
                      aria-label={t("renderer.approval.loadCircGroupAria")}
                      onChange={(e) => {
                        const id = e.target.value;
                        e.target.value = "";
                        const group = circGroups.find((g) => g.id === id);
                        if (!group) return;
                        const result = applyCirculationGroup(
                          group,
                          circulationCandidates.map((u) => u.userId)
                        );
                        setReuseDroppedNotice(
                          formatReusedDroppedNotice(
                            result.dropped.map((d) => ({
                              ...d,
                              role: "circulation" as const,
                            }))
                          )
                        );
                        if (result.applied) setValue(field._id, result.users);
                      }}
                    >
                      <option value="">{t("renderer.approval.loadGroup")}</option>
                      {circGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null;
              })()}
            </div>
            <ApprovalCirculationPicker
              selected={selected}
              candidates={circulationCandidates}
              disabled={disabled}
              onChange={(users) => setValue(field._id, users)}
            />
          </div>
        );
      }

      case "file": {
        const items: any[] = Array.isArray(value) ? value : [];
        const isUploading = uploadingFields[field._id] || false;

        const handleFileSelect = async (file: File) => {
          if (file.size > 20 * 1024 * 1024) {
            alert(t("renderer.error.fileTooLarge", { name: file.name }));
            return;
          }
          setUploadingFields((p) => ({ ...p, [field._id]: true }));
          try {
            const formData = new FormData();
            formData.append("file", file);
            const result = await FileAPI.CUploadFileForm({
              data: formData,
            });
            setValue(field._id, [
              ...items,
              {
                originalName: result.originalName,
                key: result.key,
                mimeType: result.mimeType,
                size: result.size,
              },
            ]);
          } catch (err) {
            ALERT_ERROR(err);
          } finally {
            setUploadingFields((p) => ({ ...p, [field._id]: false }));
            const ref = fileRefs.current[field._id];
            if (ref) ref.value = "";
          }
        };

        const handleDrop = (e: React.DragEvent) => {
          e.preventDefault();
          e.stopPropagation();
          const file = e.dataTransfer.files[0];
          if (file) handleFileSelect(file);
        };

        const removeItem = (index: number) => {
          setValue(
            field._id,
            items.filter((_, idx) => idx !== index)
          );
        };

        return (
          <div className={style.fileUploadArea}>
            {items.map((item, i) => {
              if (isFileAnswerLink(item)) {
                const href = sanitizeHttpUrl(item.url);
                if (!href) return null;
                const display = linkDisplayTitle({ ...item, url: href });
                const ogImage =
                  sanitizeHttpUrl(item.ogImage || "") ||
                  youtubeThumbnailUrl(href);
                return (
                  <div key={`link-${href}-${i}`} className={style.docLinkItem}>
                    <a
                      className={style.linkPreview}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <LinkPreviewThumb src={ogImage} />
                      <div className={style.linkPreviewText}>
                        <div className={style.linkPreviewTitle}>{display}</div>
                        {item.ogDescription && (
                          <div className={style.linkPreviewDesc}>
                            {item.ogDescription}
                          </div>
                        )}
                        <div className={style.linkPreviewUrl}>
                          {linkPreviewHostname(href)}
                        </div>
                      </div>
                    </a>
                    {!disabled && (
                      <button
                        type="button"
                        className={style.fileRemoveBtn}
                        onClick={() => removeItem(i)}
                        aria-label={t("renderer.file.removeAria", { name: display })}
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              }
              if (!isFileAnswerFile(item)) return null;
              return (
                <FileAttachCard
                  key={item.key}
                  file={item}
                  onPreview={setPreviewFile}
                  onRemove={disabled ? undefined : () => removeItem(i)}
                />
              );
            })}

            {isUploading && (
              <div className={style.uploadProgress}>{t("renderer.file.uploading")}</div>
            )}

            {!disabled && !isUploading && (
              <>
                <input
                  ref={(el) => {
                    fileRefs.current[field._id] = el;
                  }}
                  type="file"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileSelect(file);
                  }}
                />
                <div
                  className={style.fileDropZone}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={handleDrop}
                  onClick={() => fileRefs.current[field._id]?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileRefs.current[field._id]?.click();
                    }
                  }}
                  aria-label={t("renderer.file.uploadAria")}
                >
                  <span style={{ fontSize: "20px", opacity: 0.5 }}>📎</span>
                  <span
                    style={{ fontSize: "13px", color: "var(--text-color-2)" }}
                  >
                    <Trans
                      t={t}
                      i18nKey="renderer.file.drop"
                      components={{ a: <span style={{ color: "var(--accent-1)", fontWeight: 500 }} /> }}
                    />
                  </span>
                  <span
                    style={{
                      fontSize: "11px",
                      color: "var(--text-color-2)",
                      opacity: 0.6,
                    }}
                  >
                    {t("renderer.file.max")}
                    {items.length > 0 && t("renderer.file.attached", { n: items.length })}
                  </span>
                </div>
                <button
                  type="button"
                  className={style.docLinkAdd}
                  onClick={() => setFileLinkFieldId(field._id)}
                >
                  <span className={style.docLinkAddIcon} aria-hidden>
                    🔗
                  </span>
                  <span>{t("renderer.file.linkOnly")}</span>
                </button>
              </>
            )}
            {fileLinkFieldId === field._id && (
              <LinkAttachModal
                onClose={() => setFileLinkFieldId(null)}
                onAdd={(link) => {
                  setValue(field._id, [...items, link]);
                  setFileLinkFieldId(null);
                }}
              />
            )}
          </div>
        );
      }

      case "signature":
      case "drawing":
        return (
          <FormImageAnswerField
            mode={field.type}
            value={value}
            disabled={disabled}
            onChange={(next) => setValue(field._id, next)}
          />
        );

      case "location":
        return (
          <FormLocationAnswerField
            value={value}
            disabled={disabled}
            onChange={(next) => setValue(field._id, next)}
          />
        );

      case "link": {
        const linkData =
          typeof value === "object" && value ? value : {};
        const isFetching = fetchingOg[field._id] || false;

        const handleLinkChange = (url: string) => {
          setValue(field._id, { ...(data[field._id] || {}), url });

          if (ogFetchTimers.current[field._id]) {
            clearTimeout(ogFetchTimers.current[field._id]);
          }

          const trimmed = url.trim();
          if (trimmed) {
            ogFetchTimers.current[field._id] = setTimeout(async () => {
              try {
                setFetchingOg((p) => ({ ...p, [field._id]: true }));
                let fetchUrl = trimmed;
                if (!/^https?:\/\//i.test(fetchUrl)) {
                  fetchUrl = "https://" + fetchUrl;
                }
                const ogData = await PostAPI.RPostOgMeta({
                  query: { url: fetchUrl },
                });
                setValue(field._id, {
                  ...data[field._id],
                  url: fetchUrl,
                  ogTitle: ogData.ogTitle || undefined,
                  ogDescription: ogData.ogDescription || undefined,
                  ogImage: ogData.ogImage || undefined,
                });
              } catch {
                setValue(field._id, { ...data[field._id], url: trimmed });
              } finally {
                setFetchingOg((p) => ({ ...p, [field._id]: false }));
              }
            }, 500);
          }
        };

        return (
          <div className={style.linkFieldArea}>
            <input
              type="text"
              className={style.textInput}
              placeholder={t("renderer.link.title")}
              value={linkData.title || ""}
              onChange={(e) =>
                setValue(field._id, {
                  ...(data[field._id] || {}),
                  title: e.target.value,
                })
              }
              disabled={disabled}
            />
            <input
              type="url"
              className={style.textInput}
              placeholder="https://example.com"
              value={linkData.url || ""}
              onChange={(e) => handleLinkChange(e.target.value)}
              disabled={disabled}
            />
            {isFetching && (
              <div className={style.linkFetching}>{t("renderer.link.loading")}</div>
            )}
            {!isFetching && linkData.url && (
              <a
                href={linkData.url}
                target="_blank"
                rel="noopener noreferrer"
                className={style.linkPreview}
              >
                <LinkPreviewThumb src={linkData.ogImage} />
                <div className={style.linkPreviewText}>
                  <div className={style.linkPreviewTitle}>
                    {linkData.title || linkData.ogTitle || linkData.url}
                  </div>
                  {linkData.ogDescription && (
                    <div className={style.linkPreviewDesc}>
                      {linkData.ogDescription}
                    </div>
                  )}
                  <div className={style.linkPreviewUrl}>
                    {(() => {
                      try {
                        return new URL(linkData.url).hostname;
                      } catch {
                        return linkData.url;
                      }
                    })()}
                  </div>
                </div>
              </a>
            )}
          </div>
        );
      }

      default:
        return (
          <input
            className={style.textInput}
            value={value}
            onChange={(e) => setValue(field._id, e.target.value)}
            disabled={disabled}
          />
        );
    }
  };

  if (isLoading || !form) return null;

  type TRailAction = {
    key: string;
    icon: string;
    label: string;
    shortLabel: string;
    onClick: () => void;
    disabled?: boolean;
    primary?: boolean;
  };
  const saveDraftAction: TRailAction = {
    key: "save",
    icon: "save",
    label: isSavingDraft ? t("renderer.action.saving") : t("renderer.action.saveDraft"),
    shortLabel: isSavingDraft ? t("renderer.action.saving") : t("renderer.action.saveDraft"),
    onClick: handleSaveDraft,
    disabled: isSavingDraft || isSubmitting,
  };
  const submitAction: TRailAction = {
    key: "submit",
    icon: "send",
    label: isSubmitting ? t("renderer.action.submitting") : submitLabel,
    shortLabel: isSubmitting ? t("renderer.action.submittingShort") : t("renderer.submit.base"),
    onClick: handleSubmit,
    disabled: isSubmitting || isSavingDraft,
    primary: true,
  };
  const deleteAction = (label = t("renderer.action.delete")): TRailAction => ({
    key: "delete",
    icon: "delete",
    label,
    shortLabel: t("renderer.action.delete"),
    onClick: handleWithdraw,
    disabled: isSubmitting,
  });
  const canDeleteSubmitted =
    isSubmitted && !!myRow && (canResubmit || editingSubmitted);

  // 「새로 작성」(브라우저 초안 지우기) 단추의 말: 넓은 화면 작업 막대와 좁은 화면 단추가 같이 쓴다(#2516: 좁은 화면은 첫 누름 뒤에도 「새로 작성」이라 두 번째 누름에 경고 없이 지워졌다).
  const withdrawArmed = isLocalDraftItem && resetArmed;
  const withdrawWords = !isLocalDraftItem
    ? { title: t("renderer.action.deleteDraft"), short: t("renderer.action.delete"), icon: "delete" as const }
    : withdrawArmed
      ? { title: t("renderer.action.resetConfirm"), short: t("renderer.action.resetConfirmShort"), icon: "delete" as const }
      : { title: t("renderer.action.startOver"), short: t("renderer.action.startOver"), icon: "note_add" as const };
  const railActions: TRailAction[] = [];
  if (actionsInBanner) {
    if (canShowSaveDraft && composeDirty) railActions.push(saveDraftAction);
    if (!isLocalDraftItem || hasLocalBannerContent) {
      railActions.push({ ...deleteAction(withdrawWords.title), key: "withdraw", icon: withdrawWords.icon, shortLabel: withdrawWords.short });
    } else if (canDeleteSubmitted) {
      railActions.push(deleteAction());
    }
    if (canShowSubmit) railActions.push(submitAction);
  } else if (isReviewMode && editingSubmitted) {
    railActions.push({
      key: "cancel",
      icon: "close",
      label: t("renderer.action.cancel"),
      shortLabel: t("renderer.action.cancel"),
      onClick: () => openReview(reviewIndex),
    });
    if (isSubmitted && myRow) railActions.push(deleteAction());
    if (canShowSubmit) railActions.push(submitAction);
  } else if (isReviewMode && !editingSubmitted) {
    if (canEditReviewRow) {
      railActions.push({
        key: "edit",
        icon: "edit",
        label: t("renderer.action.edit"),
        shortLabel: t("renderer.action.editShort"),
        onClick: editCurrentResponse,
        disabled: isSubmitting,
      });
      railActions.push(deleteAction(t("renderer.action.deleteResponse")));
    }
    if (canComposeMultiple) {
      railActions.push({
        key: "reuse",
        icon: "content_copy",
        label: t("renderer.action.reuse"),
        shortLabel: t("renderer.action.reuseShort"),
        onClick: reuseCurrentResponse,
      });
    }
  } else if (
    (isComposeMode || editingSubmitted) &&
    !(isComposeMode && isSubmitted && !canResubmit)
  ) {
    if (canDeleteSubmitted) railActions.push(deleteAction());
    if (canShowSaveDraft && composeDirty) railActions.push(saveDraftAction);
    if (canShowSubmit) railActions.push(submitAction);
  }
  if (isComposeMode && !isSubmitted) railActions.unshift(importer.action);

  const reviewSubmittedAt = activeRow?._submittedAt
    ? formatDateTimeWithWeekday(activeRow._submittedAt)
    : null;

  // 필수 제출 횟수 뱃지 (기본: 머리 줄, 새 디자인: 제목 카드 안 제목 위)
  const requiredBadge =
    requiredTarget != null ? (
      <span
        className={`${style.formCardBadge} ${
          multipleQuotaReached ? style.badgeSubmitted : style.badgePending
        }`}
        title={
          multipleQuotaReached
            ? t("renderer.quota.done")
            : t("renderer.quota.required", { done: Math.min(submittedRows.length, requiredTarget), target: requiredTarget })
        }
      >
        {Math.min(submittedRows.length, requiredTarget)}/{requiredTarget}
      </span>
    ) : null;

  // 새 디자인: 왼쪽 목차 — 내 응답(제출본·작성 중) + 질문 목록과 필수 진행
  const questionFields = respondentFields.filter((f) => f.type !== "content");
  const questionNumbers = new Map(
    questionFields.map((f, i) => [f._id, i + 1] as const)
  );
  const requiredQuestions = questionFields.filter((f) => f.required);
  const requiredAnswered = requiredQuestions.filter((f) =>
    isFieldAnswered(f, data[f._id])
  ).length;

  const outlineSubmitted: TOutlineResponse[] = [];
  const outlineWriting: TOutlineResponse[] = [];
  if (canShowSubmitted) {
    submittedRows.forEach((row, i) => {
      outlineSubmitted.push({
        key: `submitted-${row._id ?? i}`,
        label: submittedOutlineLabel(row),
        tag: t("renderer.outline.submittedTag"),
        tagKind: "done",
        active: isReviewMode && reviewIndex === i,
        onClick: () => openReview(i),
      });
    });
  }
  inProgressItems.forEach((item, i) => {
    const active = isComposeMode && reviewIndex === i;
    outlineWriting.push({
      key: item.kind === "local" ? "local" : `draft-${item.row._id ?? i}`,
      label:
        item.kind === "local"
          ? t("renderer.outline.newResponse")
          : t("renderer.outline.draftAt", { date: formatMonthDay(item.row._updatedAt) }),
      tag: active ? t("renderer.outline.writing") : item.kind === "row" ? t("renderer.outline.draft") : undefined,
      tagKind: active ? "writing" : "draft",
      active,
      onClick: () => openWriteSlot(i),
    });
  });

  const goQuestion = (fieldId: string) => {
    setActiveQuestionId(fieldId);
    spyToQuestion(fieldId);
    document
      .querySelector(`[data-question-id="${fieldId}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const renderOutline = () => (
    <nav
      className={`${style.rendererOutline} ${style.noPrint}`}
      aria-label={t("renderer.outline.aria")}
    >
      <OutlineMyResponses
        submitted={outlineSubmitted}
        submittedRows={canShowSubmitted ? submittedRows : []}
        writing={outlineWriting}
        fields={form?.fields}
      />
      {questionFields.length > 0 && (
        <>
          <div className={style.builderOutlineHeading}>
            {t("renderer.outline.questions", { n: questionFields.length })}
          </div>
          {requiredQuestions.length > 0 && (
            <div className={style.outlineProgress}>
              <div className={style.outlineProgressText}>
                <span>
                  <Trans
                    t={t}
                    i18nKey="renderer.outline.requiredProgress"
                    values={{ done: requiredAnswered, total: requiredQuestions.length }}
                    components={{ b: <strong /> }}
                  />
                </span>
                <span>
                  {Math.round(
                    (requiredAnswered / requiredQuestions.length) * 100
                  )}
                  %
                </span>
              </div>
              <div className={style.outlineProgressTrack}>
                <div
                  className={style.outlineProgressFill}
                  style={{
                    width: `${
                      (requiredAnswered / requiredQuestions.length) * 100
                    }%`,
                  }}
                />
              </div>
            </div>
          )}
          {questionFields.map((field) => {
            const answered = isFieldAnswered(field, data[field._id]);
            const active = spyQuestionId === field._id;
            return (
              <button
                key={field._id}
                type="button"
                className={`${style.builderOutlineItem} ${
                  active ? style.builderOutlineItemActive : ""
                }`}
                onClick={() => goQuestion(field._id)}
              >
                <span className={style.fieldNumber}>
                  {questionNumbers.get(field._id)}
                </span>
                <span className={style.builderOutlineLabel}>
                  {field.label?.trim() || t("renderer.outline.untitled")}
                </span>
                {field.required && (
                  <span className={style.builderOutlineRequired} title={t("builder.field.required")} />
                )}
                <span
                  className={`${style.outlineCheck} ${
                    answered ? style.outlineCheckDone : ""
                  }`}
                  title={answered ? t("renderer.outline.answered") : t("renderer.outline.notAnswered")}
                >
                  {answered && "✓"}
                </span>
              </button>
            );
          })}
        </>
      )}
    </nav>
  );

  return (
    <div className={style.rendererContainer}>
      {/* 헤더: 보드 페이지 왼쪽 기준에 맞춤 (중앙 컬럼 밖).
          새 디자인에서는 따로 두지 않고 뒤로 단추를 제목 카드 안에 둔다. */}
      {!isModernStyle && (
        <div className={style.builderHeader}>
          <div className={style.builderHeaderLeft}>
            <button className={style.backBtn} onClick={() => responseGuard.confirmLeave() && onBack()}>
              <Svg type="chevronLeft" width="20px" height="20px" />
            </button>
            <span className={style.rendererHeaderTitle}>{form.title}</span>
            {requiredBadge}
          </div>
        </div>
      )}

      <div className={style.rendererStack}>
      {isModernStyle && renderOutline()}
      <div className={style.rendererLead}>
      {/* 양식 제목·설명 */}
      <div className={style.rendererHeader}>
        {isModernStyle && (
          <div className={`${style.subPageBackRow} ${style.noPrint}`}>
            <button
              type="button"
              className={`${style.backBtn} ${style.rendererCardBack}`}
              onClick={() => responseGuard.confirmLeave() && onBack()}
              title={t("builder.header.back")}
              aria-label={t("builder.header.back")}
            >
              <Svg type="chevronLeft" width="18px" height="18px" />
              {t("builder.header.backLabel")}
            </button>
          </div>
        )}
        <div className={style.rendererHeaderBody}>
          {isModernStyle && requiredBadge && (
            <div className={`${style.rendererEyebrow} ${style.noPrint}`}>
              {requiredBadge}
            </div>
          )}
          <h2 className={style.rendererTitle}>{form.title}</h2>
          <RendererCardFoot form={form}>
            {importer.button(isComposeMode && !isSubmitted)}
          </RendererCardFoot>
        </div>
      </div>

      {(isComposeMode || editingSubmitted) &&
        !(isComposeMode && isSubmitted && !canResubmit) &&
        (!actionsInBanner ||
          (isSubmitted && myRow && (canResubmit || editingSubmitted))) && (
        <div className={`${style.submitArea} ${style.noPrint} ${style.hideWhenRail}`}>
          {isSubmitted && myRow && (canResubmit || editingSubmitted) && (
              <Button type="ghost" onClick={handleWithdraw}>
                {t("renderer.action.delete")}
              </Button>
            )}
          {canShowSaveDraft && composeDirty && !actionsInBanner && (
            <Button
              type="ghost"
              onClick={handleSaveDraft}
              disabled={isSavingDraft || isSubmitting}
            >
              {isSavingDraft ? t("renderer.action.saving") : t("renderer.action.saveDraft")}
            </Button>
          )}
          {canShowSubmit && !actionsInBanner && (
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting || isSavingDraft}
            >
              {isSubmitting ? t("renderer.action.submitting") : submitLabel}
            </Button>
          )}
        </div>
      )}

      {(isClosed ||
        isNotOpen ||
        outsideWeekdayPeriod ||
        submittedThisOccurrence ||
        (isComposeMode && isSubmitted) ||
        isReviewMode) && (
        <div className={style.rendererMeta}>
          {isClosed && (
            <span className={`${style.formCardBadge} ${style.badgeClosed}`}>
              {t("renderer.state.closed")}
            </span>
          )}
          {isNotOpen && (
            <span className={`${style.formCardBadge} ${style.badgeClosed}`}>
              {t("renderer.state.notStarted")}
            </span>
          )}
          {!isClosed && !isNotOpen && outsideWeekdayPeriod && (
            <span className={`${style.formCardBadge} ${style.badgeClosed}`}>
              {t("renderer.state.outOfWindow")}
            </span>
          )}
          {!isClosed &&
            !isNotOpen &&
            submittedThisOccurrence &&
            !multipleQuotaReached && (
              <span className={`${style.formCardBadge} ${style.badgeOpen}`}>
                {t("renderer.state.roundDone")}
              </span>
            )}
          {isComposeMode && isSubmitted && (
            <span className={`${style.formCardBadge} ${style.badgeOpen}`}>
              {t("renderer.state.done")}
            </span>
          )}
          {isReviewMode && (
            <span className={`${style.formCardBadge} ${style.badgeSubmitted}`}>
              {editingSubmitted ? t("renderer.state.editing") : t("renderer.state.single")}
            </span>
          )}
        </div>
      )}

      {weekdayOn &&
        isComposeMode &&
        windowOpen &&
        openOccurrences.length > 0 &&
        form && (
          <div className={style.occurrenceList} role="list">
            {openOccurrences.map((occ) => {
              const done = hasSubmittedOccurrence(form, submittedRows, occ);
              const selectable =
                !done && unsubmittedOpenOccurrences.length > 1;
              const selected = selectedOccurrenceKey === occ.key;
              return (
                <button
                  key={occ.key}
                  type="button"
                  role="listitem"
                  className={`${style.occurrenceChip} ${
                    selected && selectable ? style.occurrenceChipSelected : ""
                  } ${done ? style.occurrenceChipDone : ""}`}
                  aria-pressed={selectable ? selected : undefined}
                  disabled={done || !selectable}
                  onClick={() => {
                    if (selectable) setSelectedOccurrenceKey(occ.key);
                  }}
                >
                  <span>{formatOccurrenceStatusLabel(occ)}</span>
                  <span className={style.occurrenceChipStatus}>
                    {done ? t("renderer.occurrence.done") : t("renderer.occurrence.left")}
                  </span>
                </button>
              );
            })}
          </div>
        )}

      {((isComposeMode && inProgressItems.length > 1) ||
        (isReviewMode && listRows.length > 0)) && (
        <div className={style.reviewNav}>
          <button
            type="button"
            className={style.reviewNavBtn}
            disabled={reviewIndex <= 0}
            onClick={() => goListRow(reviewIndex - 1)}
            title={isComposeMode ? t("renderer.nav.prevDraft") : t("renderer.nav.prevResponse")}
          >
            <Svg type="chevronLeft" width="18px" height="18px" />
          </button>
          <span className={style.reviewNavCount}>
            {t(isComposeMode ? "renderer.nav.draftCount" : "renderer.nav.responseCount", {
              n: reviewIndex + 1,
              total: (isComposeMode ? inProgressItems : listRows).length,
            })}
          </span>
          <button
            type="button"
            className={style.reviewNavBtn}
            disabled={
              reviewIndex >=
              (isComposeMode ? inProgressItems : listRows).length - 1
            }
            onClick={() => goListRow(reviewIndex + 1)}
            title={isComposeMode ? t("renderer.nav.nextDraft") : t("renderer.nav.nextResponse")}
          >
            <Svg type="chevronRight" width="18px" height="18px" />
          </button>
        </div>
      )}

      </div>
      <div className={style.rendererWithRail}>
      <div className={style.rendererBody}>

      {/* 퀴즈 점수 배너 */}
      {quizScoreVisible && activeRow && (
        <div className={style.quizScoreBanner}>
          <div className={style.quizScoreIcon}>📝</div>
          <div className={style.quizScoreText}>
            <strong>
              {t(quizScoreKey(activeRow.data?._quiz_total), {
                score: activeRow.data?._quiz_score ?? 0,
                total: activeRow.data?._quiz_total ?? 0,
              })}
            </strong>
            {activeRow.data?._quiz_total > 0 && (
              <span>
                (
                {Math.round(
                  ((activeRow.data?._quiz_score ?? 0) /
                    activeRow.data._quiz_total) *
                    100
                )}
                %)
              </span>
            )}
          </div>
        </div>
      )}

      {/* 평가 결과 (확정 후만) */}
      {assessmentFinalized &&
        activeRow?.data?._assessment &&
        form && (
          <AssessmentResultBanner
            form={form}
            assessment={activeRow.data._assessment as TAssessmentData}
          />
        )}

      {/* 평가 대기 */}
      {assessmentPending && (
        <div className={style.readonlyBanner}>
          <div className={style.readonlyBannerText}>
            <strong>{t("renderer.alert.assignSubmitted")}</strong>
            <span>{t("renderer.assess.pending")}</span>
          </div>
        </div>
      )}

      {importer.popup}
      {(showLocalBanner || isServerDraftSlot) && (
        <div className={style.readonlyBanner}>
          <div className={style.readonlyBannerText}>
            <strong>
              {isLocalDraftItem
                ? hasLocalBannerContent
                  ? t("renderer.banner.localSaved")
                  : t("renderer.banner.writingNew")
                : composeDirty ? t("renderer.banner.editing") : t("renderer.banner.saved")}
            </strong>
            {isLocalDraftItem && hasLocalBannerContent && lastSavedAt && (
              <span>
                {t("renderer.banner.savedAt", {
                  time: new Date(lastSavedAt).toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit" }),
                })}
              </span>
            )}
            {activeRow?._updatedAt && (
              <span>
                {t("renderer.banner.savedOn", { time: formatDateTimeWithWeekday(activeRow._updatedAt) })}
              </span>
            )}
          </div>
          <div className={`${style.reviewBannerActions} ${style.noPrint} ${style.hideWhenRail}`}>
            {canShowSaveDraft && composeDirty && (
              <button
                type="button"
                className={style.reviewReuseBtn}
                onClick={handleSaveDraft}
                disabled={isSavingDraft || isSubmitting}
                title={t("renderer.action.saveDraft")}
              >
                {isSavingDraft ? t("renderer.action.saving") : t("renderer.action.saveDraft")}
              </button>
            )}
            {(!isLocalDraftItem || hasLocalBannerContent) && (
            <button
              type="button"
              className={style.reviewReuseBtn}
              onClick={handleWithdraw}
              disabled={isSubmitting}
              title={withdrawWords.title}
            >
              {withdrawWords.short}
            </button>
            )}
            {canShowSubmit && (
              <button
                type="button"
                className={`${style.reviewReuseBtn} ${style.reviewReuseBtnPrimary}`}
                onClick={handleSubmit}
                disabled={isSubmitting || isSavingDraft}
                title={submitLabel}
              >
                {isSubmitting ? t("renderer.action.submitting") : submitLabel}
              </button>
            )}
          </div>
        </div>
      )}

      {isReviewMode && editingSubmitted && (
        <div className={style.readonlyBanner}>
          <div className={style.readonlyBannerText}>
            <strong>{t("renderer.banner.editing")}</strong>
            {reviewSubmittedAt && <span>{t("renderer.banner.submittedAt", { time: reviewSubmittedAt })}</span>}
          </div>
          <div className={`${style.reviewBannerActions} ${style.noPrint} ${style.hideWhenRail}`}>
            <button
              type="button"
              className={style.reviewReuseBtn}
              onClick={() => openReview(reviewIndex)}
            >
              {t("renderer.action.cancel")}
            </button>
          </div>
        </div>
      )}

      {/* 개별 보기: 안내 카드 (수정·삭제·재사용은 박스 안) */}
      {isReviewMode && !editingSubmitted && (
        <div className={style.readonlyBanner}>
          <div className={style.readonlyBannerText}>
            <strong>
              {canEditReviewRow
                ? t("renderer.banner.canEdit")
                : reviewApprovalLocked
                  ? t("renderer.banner.approvalLocked")
                  : t("renderer.banner.locked")}
            </strong>
            {reviewSubmittedAt && <span>{t("renderer.banner.submittedAt", { time: reviewSubmittedAt })}</span>}
          </div>
          {(canEditReviewRow || canComposeMultiple) && (
            <div className={`${style.reviewBannerActions} ${style.noPrint} ${style.hideWhenRail}`}>
              {canEditReviewRow && (
                <button
                  type="button"
                  className={style.reviewReuseBtn}
                  onClick={editCurrentResponse}
                  disabled={isSubmitting}
                  title={t("renderer.action.edit")}
                >
                  {t("renderer.action.editShort")}
                </button>
              )}
              {canEditReviewRow && (
                <button
                  type="button"
                  className={style.reviewReuseBtn}
                  onClick={handleWithdraw}
                  disabled={isSubmitting}
                  title={t("renderer.action.deleteResponse")}
                >
                  {t("renderer.action.delete")}
                </button>
              )}
              {canComposeMultiple && (
                <button
                  type="button"
                  className={style.reviewReuseBtn}
                  onClick={reuseCurrentResponse}
                  title={t("renderer.action.reuse")}
                >
                  {t("renderer.action.reuseShort")}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 제출 완료 배너 (작성 모드) */}
      {isComposeMode &&
        isSubmitted &&
        !canResubmit &&
        !quizScoreVisible &&
        !assessmentPending &&
        !assessmentFinalized && (
        <div className={style.successBanner}>
          <div className={style.successIcon}>✓</div>
          <div className={style.successText}>
            <strong>
              {form?.settings.assessmentMode
                ? t("renderer.alert.assignSubmitted")
                : t("renderer.alert.submitted")}
            </strong>
            <span>
              {myRow?._submittedAt &&
                t("renderer.banner.submittedAt", { time: formatDateTimeWithWeekday(myRow._submittedAt) })}
            </span>
          </div>
        </div>
      )}
      {/* 응답자 필드 */}
      {(!isSubmitted || canResubmit || form?.settings.showOwnResponse !== false || quizScoreVisible || assessmentFinalized || assessmentPending || isReviewMode || isComposeMode) &&
        respondentFields.map((field) => {
          if (field.type === "content") {
            return (
              <div key={field._id} className={style.questionItem}>
                {field.label?.trim() && (
                  <div className={style.questionLabel}>
                    <span className={style.questionLabelText}>{field.label}</span>
                  </div>
                )}
                <div className={style.contentFieldBody}>
                  <DocumentView content={field.content || ""} />
                  <FieldDocResources
                    attachments={field.attachments}
                    links={field.links}
                    onPreview={setPreviewFile}
                  />
                </div>
              </div>
            );
          }

          const disabled = isComposeMode
            ? !canSubmit
            : isReviewMode
              ? !editingSubmitted
              : isSubmitted
                ? !canResubmit
                : !canSubmit;
          const quizMark = getQuizMark(field);

          const assessmentRubrics =
            form?.settings.assessmentMode && field.gradingMethod === "rubric"
              ? getFieldRubrics(field, form.rubrics)
              : [];
          const assessmentGrade = assessmentFinalized
            ? (activeRow?.data?._assessment as TAssessmentData | undefined)
                ?.byField?.[field._id]
            : undefined;
          const assessmentSelected =
            assessmentFinalized && assessmentRubrics.length
              ? selectedLevelsFromDraft(
                  {
                    levelId: assessmentGrade?.levelId,
                    byRubric: assessmentGrade?.byRubric,
                  },
                  assessmentRubrics
                )
              : {};

          return (
            <div
              key={field._id}
              className={style.questionWithAssessment}
              data-question-id={field._id}
              onFocusCapture={() => setActiveQuestionId(field._id)}
            >
              <div
                className={`${style.questionItem} ${
                  activeQuestionId === field._id
                    ? style.questionItemActive
                    : ""
                } ${
                  quizMark === true
                    ? style.questionCorrect
                    : quizMark === false
                      ? style.questionWrong
                      : ""
                }`}
              >
                <div className={style.questionLabel}>
                  {isModernStyle && (
                    <span className={style.fieldNumber}>
                      {questionNumbers.get(field._id)}
                    </span>
                  )}
                  <span className={style.questionLabelText}>{field.label}</span>
                  {field.required && (
                    <span className={style.requiredMark}>*</span>
                  )}
                  {quizMark === true && (
                    <span className={style.quizMarkCorrect}>✓</span>
                  )}
                  {quizMark === false &&
                    form.settings.quizSettings?.showWrongMarks && (
                      <span className={style.quizMarkWrong}>✗</span>
                    )}
                  {field.points != null &&
                    field.points > 0 &&
                    form.settings.quizMode && (
                      <span className={style.pointsBadge}>
                        {t(field.points === 1 ? "renderer.quiz.pointsOne" : "renderer.quiz.pointsMany", { n: field.points })}
                      </span>
                    )}
                </div>
                {renderField(field, disabled)}
                {errors[field._id] && (
                  <div className={style.questionError}>{errors[field._id]}</div>
                )}
                {/* 퀴즈 정답 표시 */}
                {quizAnswerVisible &&
                  field.correctAnswer !== undefined &&
                  field.correctAnswer !== null && (
                    <div className={style.correctAnswerHint}>
                      {t("renderer.quiz.answer", {
                        answer: Array.isArray(field.correctAnswer)
                          ? field.correctAnswer.join(", ")
                          : String(field.correctAnswer),
                      })}
                    </div>
                  )}
              </div>
              {assessmentRubrics.length > 0 && (
                <aside
                  className={style.questionAssessmentAside}
                  aria-label={t("renderer.assess.criteriaAria", { label: field.label })}
                >
                  <div className={style.questionAssessmentAsideHeader}>
                    <span className={style.questionAssessmentAsideTitle}>
                      {t("renderer.assess.criteria")}
                    </span>
                    <span
                      className={style.questionAssessmentAsideHint}
                      title={t("renderer.assess.forGradingHint")}
                    >
                      <Svg type="info-circle" width="12px" height="12px" />
                      {t("renderer.assess.forGrading")}
                    </span>
                  </div>
                  <FieldRubricPanel
                    rubrics={assessmentRubrics}
                    mode="criteria"
                    selectedByRubric={assessmentSelected}
                    toggleLabel={t("renderer.assess.more")}
                  />
                </aside>
              )}
            </div>
          );
        })}

      {/* owner 필드 중 응답자에게 공개된 것 (읽기전용) */}
      {visibleOwnerFields.length > 0 && (isSubmitted || isReviewMode) && (
        <>
          {visibleOwnerFields.map((field) => (
            <div key={field._id} className={style.questionItem}>
              <div className={style.questionLabel}>
                <span className={style.questionLabelText}>{field.label}</span>
                <span
                  style={{
                    fontSize: "11px",
                    color: "var(--text-color-2)",
                    marginLeft: "8px",
                  }}
                >
                  {t("renderer.owner.tag")}
                </span>
              </div>
              {renderField(field, true)}
            </div>
          ))}
        </>
      )}

      {/* 양식에서 삭제된 필드의 기존 응답 */}
      {orphanResponses.length > 0 && (
        <div className={style.orphanResponses}>
          <div className={style.orphanResponsesTitle}>{t("renderer.orphan.title")}</div>
          <p className={style.orphanResponsesHint}>
            {t("renderer.orphan.hint")}
          </p>
          {orphanResponses.map(([key, val]) => (
            <div key={key} className={style.questionItem}>
              <div className={style.questionLabel}>
                <span className={style.questionLabelText}>{t("renderer.orphan.deleted")}</span>
                <span className={style.orphanKey}>{key.slice(0, 8)}…</span>
              </div>
              <div className={style.orphanValue}>
                {formatOrphanValue(val)}
              </div>
            </div>
          ))}
        </div>
      )}

      </div>
      {railActions.length > 0 && (
        <div
          className={`${style.formActionRail} ${style.noPrint}`}
          role="toolbar"
          aria-label={t("renderer.action.aria")}
        >
          {railActions.map((action) => (
            <button
              key={action.key}
              type="button"
              className={`${style.railActionBtn} ${
                action.primary ? style.railActionBtnPrimary : ""
              }`}
              onClick={action.onClick}
              disabled={action.disabled}
              title={action.label}
              aria-label={action.label}
            >
              <RailIcon icon={action.icon} size={20} />
              <span className={style.railActionLabel}>{action.shortLabel}</span>
            </button>
          ))}
        </div>
      )}
      </div>
      </div>
      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />
    </div>
  );
};

export default AltFormRenderer;
