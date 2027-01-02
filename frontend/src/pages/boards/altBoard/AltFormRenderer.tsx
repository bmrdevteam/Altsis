import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import style from "./altBoard.module.scss";
import { TBoard } from "types/board";
import {
  TAltForm,
  TAltFormField,
  TApprovalPersonGroup,
  TAssessmentData,
} from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import useFormResponseGuard from "./useFormResponseGuard";
import PersonAnswer from "./answers/PersonAnswer";
import TableAnswer from "./answers/TableAnswer";
import answerStyle from "./answers/answers.module.scss";
import CarryCard from "./carry/CarryCard";
import NextCard from "./carry/NextCard";
import type { TOpenActivity } from "./carry/openActivity";
import useCarry, { carriedFrom, FROM_KEY, splitCarried } from "./carry/useCarry";
import EditorAnswerField from "./editorField/EditorAnswerField";
import { editorOf, extraFilesOf } from "./editorField/fieldEditor";
import useEditorAnswers from "./editorField/useEditorAnswers";
import DriveAttach from "components/drive/attach/DriveAttach";
import FormFileAnswerList from "./FormFileAnswerList";
import { CommitDateInput, DateInputWithOverlay, dateRangeError } from "./CommitDateInput";
import { clockLabel, dayKeyLabel, dayKeysBetween, dayKeyWeekday, hasDateWindow, isOutsideDateWindow, selectableDayKeys } from "./formDates";
import SeatBadge from "./SeatBadge";
import SeatNotice from "./SeatNotice";
import SignupChoice from "./SignupChoice";
import useSignupSeats from "./useSignupSeats";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useRegisterAlterFormResponse from "hooks/useRegisterAlterFormResponse";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useScrollSpy from "hooks/useScrollSpy";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import { DocumentView, MarkdownEditor, MarkdownWysiwygView } from "components/markdown";
import { starKey } from "./pointsKeys";
import { answerKeyText } from "./quizAnswerKey";
import QuizScoreBanner, { QuizFieldScore, quizResultOpen } from "./QuizScoreBanner";
import ExamScreen from "./exam/ExamScreen";
import ExamStart from "./exam/ExamStart";
import { examOf } from "./exam/examRules";
import useExam from "./exam/useExam";
import { isFieldVisible } from "./fieldVisible";
import type { TCarryItem } from "types/activityLink";
import { isCalculated, isTableField, readTable, withCalculated } from "utils/activityCalc";
import {
  formHasCirculationField,
  getApprovalCirculation,
  getApprovalComposeRows,
  getEffectiveApprovalLineSteps,
  getApprovalLineSteps,
  getCirculationConfig,
  getRequiredApprovalError,
  isApprovalLocked,
  normalizeApprovalValue,
  TApprovalApprover,
} from "utils/approvalLine";
import { placeNewGroupSteps } from "utils/approvalGroupLine";
import {
  approvalPicks,
  buildApprovalFromPicks,
  nestedCirculationUsers,
} from "utils/formResponsePeople";
import { isApprovalRejected } from "utils/approvalRejected";
import { getRequiredResponseCount, isResponseQuotaUsed, spentResponseCount } from "./activityStatusVisual";
import {
  formatOccurrenceStatusLabel,
  getOpenOccurrences,
  hasSubmittedCurrentOccurrence,
  hasSubmittedOccurrence,
  isWeekdayScheduleEnabled,
} from "./weekdaySchedule";
import FieldRubricPanel, {
  getFieldRubrics,
  selectedLevelsFromDraft,
} from "./FieldRubricPanel";
import AssessmentResultBanner from "./AssessmentResultBanner";
import FilePreviewModal from "./FilePreviewModal";
import OrphanAnswers from "./OrphanAnswers";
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
import ActivityOutputView from "./output/ActivityOutputView";
import OutputBar from "./output/OutputBar";
import { isAnswerSheet } from "utils/activityOutput/marks";
import OutputPreview from "./output/OutputPreview";
import OutputViewSwitch, { TOutputView } from "./output/OutputViewSwitch";
import useWideScreen from "./output/useWideScreen";
import outputStyle from "./output/output.module.scss";
import head from "./builderHead.module.scss";
import TimePicker from "components/timePicker/TimePicker";
import FieldDocResources from "./FieldDocResources";
import DepositCard from "./deposit/DepositCard";
import DepositChoice from "./deposit/DepositChoice";
import SettingsHint from "./SettingsHint";
import { Trans, useTranslation } from "react-i18next";
import { formatDateTimeWithWeekday, weekdayLabel, withSchoolZone } from "i18n/format";
import { countKey } from "i18n/countKey";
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
import { getDeadlineRemainingLabel } from "./activityDeadline";
import DeadlineLabel from "./DeadlineLabel";
import RendererCardFoot from "./RendererCardFoot";
import { ResponseActionRail, ResponseBannerActions, ResponseHead, TResponseAction } from "./ResponseActionBar";
import FormAiChatAnswer from "./FormAiChatAnswer";
import { canUseFormAiChat } from "./formAiPermission";
import { isAiForbidden } from "./formAiUse";
import { usePauseAlter } from "hooks/alterPause";
import OutlineMyResponses, {
  formatMonthDay,
  submittedOutlineLabels,
  TOutlineResponse,
} from "./OutlineMyResponses";
import { isAiChatRequiredMet, markWithoutAi } from "./formAiChat";
import { isFieldAnswered } from "./formFieldAnswered";
import {
  buildInProgressDraftList,
  canCreateAdditionalDraft,
  canSubmitReviewDraft,
  isDraftSheetRow,
  firstWriteItem,
  LOCAL_DRAFT_ITEM,
  splitMyRows,
  TInProgressDraftItem,
  sortDraftRows,
  sortMyRowsForReview,
  sortSubmittedRows,
} from "./sheetRowDraft";
import {
  answerDraftPlace,
  clearSavedLocalDrafts,
  formResponseDraftStorageKey,
  hasLocalComposeDraft,
  readFormResponseDraft,
} from "./formResponseLocalDraft";
import useFocusAfterLock from "hooks/useFocusAfterLock";
import useSaveKey from "hooks/useSaveKey";
import { useFormResponseDraft } from "./useFormResponseDraft";
import MultiSelectField from "./MultiSelectField";
import TickField from "./TickField";
import { FormImageAnswerField } from "./FormImageAnswer";
import { FormLocationAnswerField } from "./FormLocationAnswer";
import { isSpecialAnswerFilled } from "./formSpecialAnswer";
import { shownStepLabel } from "utils/approvalStepLabel";
import { getMyAltBoardRole, isFormRespondent } from "./formAccess";

type Props = {
  board: TBoard;
  formId: string;
  onBack: () => void;
  /** URL mode=respond|drafts|responses 로 시작. drafts는 작성으로 연다. */
  initialViewMode?: TFormViewMode;
  /** mode=responses일 때 이 행을 연다. 작성 중이면 해당 초안 칸. */
  initialReviewRowId?: string | null;
  /** 이 응답(앞 활동에 낸 내 응답)에서 이어 쓴다 */
  initialFrom?: string | null;
  /** 이어 쓸 다음 활동이나 앞 응답을 연다 */
  onOpenLinked?: (formId: string, opening: TOpenActivity) => void;
  /** standalone에서 URL mode 동기화 */
  onViewModeChange?: (mode: TFormViewMode) => void;
  /** 문서 보기에서 복사해 온 새 응답 초안 */
  initialReuseData?: Record<string, any> | null;
  initialReuseNotice?: string | null;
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
  return seedComposePickDefaults(withCalculated(fields, next), fields, pickCandidateIdsFromForm(form, board));
};

/** 쓰는 자리. 바뀌면 다른 응답을 쓰는 것이다. */
const writeSlotOf = (viewMode: string, editingSubmitted: boolean, row: TAltSheetRow | null) => `${viewMode}:${editingSubmitted}:${row?._id || ""}`;

const AltFormRenderer = ({
  board,
  formId,
  onBack,
  initialViewMode = "compose",
  initialReviewRowId,
  initialFrom,
  onOpenLinked,
  onViewModeChange,
  initialReuseData,
  initialReuseNotice,
}: Props) => {
  const { t } = useTranslation("forms");
  const { AltFormAPI, AltSheetRowAPI, FileAPI, PostAPI } = useAPIv2();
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
  /** 고르지 않으면: 낸 응답은 문서로, 쓰는 응답은 문항으로 */
  const [pickedView, setPickedView] = useState<TOutputView | null>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  // 새 디자인은 왼쪽에 목차가 있어 더 넓어야 셋이 나란히 선다
  const wideEnough = useWideScreen(isModernStyle ? 1440 : 1200);
  const [data, setPlainData] = useState<Record<string, any>>({});
  const fieldsRef = useRef<TAltFormField[]>([]);
  fieldsRef.current = form?.fields || [];
  /** 답이 바뀔 때마다 금액과 합계를 다시 셈한다. 저장할 때 서버가 같은 셈을 다시 한다 */
  const setData = useCallback<typeof setPlainData>(
    (action) => setPlainData((prev) => withCalculated(fieldsRef.current, typeof action === "function" ? action(prev) : action)),
    []
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [reuseDroppedNotice, setReuseDroppedNotice] = useState<string | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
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

  /** 열면 낸 응답부터 보일지: 더 낼 것이 없거나, 반려된 응답뿐이라 까닭을 먼저 읽을 때. 새로 쓰던 것이 있으면 그것을 연다. */
  const opensSubmittedFirst = (target: TAltForm, rows: TAltSheetRow[]) => {
    const { submittedRows: done, draftRows: drafts } = splitMyRows(rows);
    const writingAgain = drafts.length > 0 || hasLocalComposeDraft(currentUser?._id, target._id);
    return isResponseQuotaUsed(target, writingAgain ? spentResponseCount(target, done) : done.length);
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
        const readFirst = opensSubmittedFirst(loadedForm, loadedRows);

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
        } else if (startInReview || (readFirst && canReviewSubmitted)) {
          const row = submitted[submittedIdx] || submitted[0];
          setReviewIndex(submittedIdx);
          setViewMode("review");
          setMyRow(null);
          setIsSubmitted(false);
          setData(applyFieldDefaults(loadedForm.fields, row?.data || {}));
        } else {
          const item = firstWriteItem(drafts, initialReviewRowId, hasLocalComposeDraft(currentUser?._id, loadedForm._id));
          setViewMode("compose");
          setReviewIndex(0);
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

        setIsLoading(false);
      })
      .catch((err) => {
        ALERT_ERROR(err);
        onBack();
      });
  }, [formId, reloadKey]);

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
  const spentCount = spentResponseCount(form, submittedRows);
  const hasLocalNew =
    !!currentUser?._id &&
    !!form &&
    hasLocalComposeDraft(currentUser._id, form._id);
  const isComposeMode = viewMode === "compose";
  /** 지금 쓰는 칸은 순번이 아니라 쓰는 응답(myRow)으로 찾는다: 새 응답 칸이 생기고 없어져도 다른 초안으로 밀리지 않는다 */
  const activeDraftRow = isComposeMode ? draftRows.find((row) => row._id === myRow?._id) : undefined;
  // 더 쓸 수 없으면(한 번만 내는 활동에 초안이 있을 때) 빈 「새 응답」을 보이지 않는다. 쓰던 글이 남아 있으면 보인다.
  const withLocalSlot =
    (isComposeMode && !activeDraftRow) || hasLocalNew || canCreateAdditionalDraft(form, spentCount, draftRows.length);
  const inProgressItems = useMemo(
    () => buildInProgressDraftList(myRows, withLocalSlot),
    [myRows, withLocalSlot]
  );
  const isReviewMode = viewMode === "review";
  const listRows = isReviewMode ? submittedRows : [];
  const activeInProgress: TInProgressDraftItem | null = !isComposeMode
    ? null
    : activeDraftRow
      ? { kind: "row", row: activeDraftRow }
      : LOCAL_DRAFT_ITEM;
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
  const writeSlot = writeSlotOf(viewMode, editingSubmitted, myRow);
  const responseGuard = useFormResponseGuard({
    isLoading,
    editing: isComposeMode || editingSubmitted,
    fields: form?.fields,
    resetKey: writeSlot,
  });
  const editorAnswers = useEditorAnswers(writeSlot, form?.fields);
  /** 저장이 끝나면 저장된 응답으로 칸을 다시 채운다. 그사이 쓴 것이 사라지지 않게 저장하는 동안 잠근다. */
  const lock = isSubmitting || isSavingDraft ? { inert: "" } : {};
  useFocusAfterLock(isSavingDraft);

  const canShowSubmitted =
    form?.settings.showOwnResponse !== false && submittedRows.length > 0;
  /** 다 내서 새로 쓸 것이 없고 낸 응답만 보는 활동. 빈 양식을 열면 낼 수 없거나, 고칠 수 있는 활동에서는 낸 응답을 덮어썼다. 시험은 끝난 화면을 스스로 보인다. */
  const nothingLeftToWrite =
    !!form && canShowSubmitted && !examOf(form) && isResponseQuotaUsed(form, spentCount);

  const readLocalNewData = () => {
    if (!currentUser?._id || !form) return {};
    return (
      readFormResponseDraft(
        formResponseDraftStorageKey(currentUser._id, form._id, "new")
      )?.data || {}
    );
  };

  const openWriteSlot = (item: TInProgressDraftItem, asked = false) => {
    if (!form || (!asked && !responseGuard.confirmLeave())) return; // 다른 응답을 열기 전에 고친 것을 묻는다(#2622)
    skipNextExternalViewMode.current = true;
    setEditingSubmitted(false);
    setReviewIndex(0);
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

  /** 작성을 열 칸: 새 응답을 쓸 수 있거나 쓰던 글이 있으면 새 응답, 아니면 가장 최근 초안 */
  const firstWriteSlot = (rows: TAltSheetRow[]) => {
    const { submittedRows: done, draftRows: drafts } = splitMyRows(rows);
    const withLocal = hasLocalComposeDraft(currentUser?._id, form?._id) || canCreateAdditionalDraft(form, spentResponseCount(form, done), drafts.length);
    return buildInProgressDraftList(rows, withLocal)[0];
  };
  const startCompose = () => openWriteSlot(firstWriteSlot(myRows));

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
      if (canShowSubmitted && form && !examOf(form) && opensSubmittedFirst(form, myRows)) openReview(0); // 쓰는 주소(mode=respond)로 와도 낸 응답을 연다
      else startCompose();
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

  /** ‹ › 로 넘기는 목록에서 지금 자리 */
  const navIndex = isComposeMode
    ? inProgressItems.findIndex((item) => (item.kind === "row" ? item.row === activeDraftRow : !activeDraftRow))
    : reviewIndex;
  const goListRow = (nextIndex: number) => {
    if (isComposeMode) {
      if (inProgressItems[nextIndex]) openWriteSlot(inProgressItems[nextIndex]);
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

  /** 「이전 응답」을 보일 응답. 새로 쓰는 중이면 없다. */
  const output = form?.output;
  const reading = isReviewMode && !editingSubmitted;
  // 활동지는 쓰는 글이 곧 문서라 옆에 한 번 더 보이지 않고 넓게 쓴다
  const writesPaper = !!output && !reading && isAnswerSheet(output.content, form?.fields || []);
  const beside = !!output && !reading && wideEnough && !writesPaper;
  const showsOutput = !!output && !beside && (pickedView ?? (reading ? "document" : "answers")) === "document";
  useEffect(() => setPickedView(null), [reading]);
  const orphanRow = isReviewMode || isServerDraftSlot ? activeRow : isSubmitted ? myRow : null;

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
  /** 이 사람에게 활동 챗봇이 닫혀 있다: 챗봇 대신 교사가 적은 할 일을 보이고, 필수여도 대화 없이 낸다 */
  const aiForbidden = schoolRole === "student" && isAiForbidden(form); // 교사가 AI를 불허한 활동
  usePauseAlter(aiForbidden && (isComposeMode || editingSubmitted));
  const aiChatClosed = aiForbidden || !canUseFormAiChat(currentSchool, schoolRole, currentUser?._id);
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
  /** 낸 것이 있어도 하나 더 낼 수 있다: 여러 번 내는 활동이거나, 낸 것이 반려되었다 */
  const canComposeMultiple =
    (!!form?.settings.allowMultipleResponses || (submittedRows.length > 0 && spentCount === 0)) &&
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
        spentCount,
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

  const seatsEditable = !!form && (isReviewMode ? editingSubmitted : !isComposeMode && isSubmitted ? canResubmit : canSubmit);
  const seats = useSignupSeats({
    form,
    data,
    setData,
    setErrors,
    editable: seatsEditable,
    mine: activeRow && !isDraftSheetRow(activeRow) ? activeRow : null,
  });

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

  /* ── 퀴즈의 시험: 시작해야 문항이 오고, 푸는 동안은 시험 화면만 보인다 ── */
  const { settings: examSettings, exam, ...examRun } = useExam({
    form,
    answers: data,
    onOpen: (opened, answers) => {
      setForm(opened);
      setViewMode("compose");
      setErrors({});
      setData(applyFieldDefaults(opened.fields, answers));
    },
    onDone: () => setReloadKey((key) => key + 1), // 낸 응답과 점수를 다시 읽는다
    answersToSubmit: () => withEditorAnswers(data),
  });
  const findMissingInExam = async () => {
    try {
      const found = findErrors(await withEditorAnswers(data));
      setErrors(found);
      return Object.keys(found);
    } catch (err) {
      ALERT_ERROR(err);
      return [""]; // 글을 올리지 못했다. 제출 창을 열지 않는다
    }
  };

  /* ── 이어 쓰기: 앞 활동에 낸 응답의 답을 옮겨 쓴다 ── */
  const carry = useCarry(form?._id, isComposeMode && !!form && !examSettings);
  const linkedFrom = data[FROM_KEY] || activeRow?._from;
  const pickCarried = (item: TCarryItem) => {
    setComposeDirty(true);
    setErrors({});
    setData((prev) => ({ ...prev, ...item.data, [FROM_KEY]: carriedFrom(item) }));
  };
  const openLinked = (id: string, opening: TOpenActivity) => responseGuard.confirmLeave() && onOpenLinked?.(id, opening);
  const startedFrom = useRef<string | null>(null);
  useEffect(() => {
    if (!form || !initialFrom || startedFrom.current === initialFrom) return;
    const item = carry?.items.find(({ row }) => row === initialFrom);
    if (!item) return;
    startedFrom.current = initialFrom;
    const local = readLocalNewData();
    if (nothingLeftToWrite || local[FROM_KEY]?.row === initialFrom) return; // 새로 고침: 쓰던 것을 그대로 둔다
    if (hasLocalNew && !window.confirm(t("carry.replace"))) return;
    openWriteSlot(LOCAL_DRAFT_ITEM, true);
    setData(applyFieldDefaults(form.fields, { ...item.data, [FROM_KEY]: carriedFrom(item) }));
    setComposeDirty(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 이어 쓸 응답을 읽었을 때 한 번
  }, [carry, form, initialFrom]);

  const importer = useImportResponse(form, data, setData, setComposeDirty);
  const localDraftKey =
    currentUser?._id &&
    form &&
    !examSettings && // 시험의 답은 useExam이 서버에 저장한다
    (isComposeMode || editingSubmitted)
      ? formResponseDraftStorageKey(
          currentUser._id,
          form._id,
          myRow?._id || "new"
        )
      : null;
  const { lastSavedAt } = useFormResponseDraft({
    enabled:
      !examSettings &&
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
  const quizOpen = (reveal?: string) => !!form?.settings.quizMode && hasSubmittedViewRow && quizResultOpen(reveal, activeRow?.data, !!isClosed);
  const quizScoreVisible = quizOpen(form?.settings.quizSettings?.scoreReveal);
  const quizAnswerVisible = quizOpen(form?.settings.quizSettings?.answerReveal);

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
    if (!examSettings) responseGuard.noteChange(fieldId); // 시험의 답은 쓰는 대로 저장한다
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
    !examSettings &&
    !aiForbidden &&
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

  /** 에디터 칸에 쓴 답은 저장·제출할 때 파일로 올려 응답 값에 넣는다 */
  const withEditorAnswers = async (now: Record<string, any>) => {
    if (!editorAnswers.hasEdits()) return now;
    const next = await editorAnswers.flush(now);
    setData(next);
    return next;
  };

  /** 비었거나 잘못된 칸. data: 검사할 답 */
  const findErrors = (data: Record<string, any>) => {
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
        if (field.required && !aiChatClosed && !isAiChatRequiredMet(value)) {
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
          if (!v.allowedDays.includes(dayKeyWeekday(value))) {
            newErrors[field._id] = t("renderer.error.dayNotAllowed");
          }
        }
        // 시간 윈도우 검증
        if (v && isOutsideDateWindow(value, v)) newErrors[field._id] = t("renderer.error.dateWindow");
      }
    }
    return newErrors;
  };

  const validate = (data: Record<string, any>): boolean => {
    const newErrors = findErrors(data);
    setErrors(newErrors);
    // 빠진 칸이 화면 밖이면 단추가 고장 난 것처럼 보였다: 첫 빈 칸으로 가고 몇 개인지 알린다(#2651)
    const missed = (form?.fields || []).filter((field) => newErrors[field._id]);
    if (missed.length) { goQuestion(missed[0]._id); window.alert(t(countKey("renderer.error.checkCount", missed.length), { n: missed.length })); }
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

  /** 퀴즈 정답은 낸 뒤에야 서버가 보낸다. 못 받으면 정답 줄만 빠지고, 다시 열면 보인다. */
  const loadAnswerKey = (target: TAltForm) => {
    if (target.settings.quizSettings?.answerReveal !== "immediately") return;
    AltFormAPI.RAltForm({ params: { _id: target._id } })
      .then(({ form: next }: { form: TAltForm }) => setForm((now) => (now?._id === next._id ? next : now)))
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
    let answers = data;
    if (editorAnswers.hasEdits()) {
      submitLockRef.current = true;
      setIsSubmitting(true);
      try {
        answers = await withEditorAnswers(data);
      } catch (err) {
        return ALERT_ERROR(err);
      } finally {
        submitLockRef.current = false;
        setIsSubmitting(false);
      }
    }
    if (!validate(answers)) return;

    submitLockRef.current = true;
    setIsSubmitting(true);
    seats.clearNotice();
    try {
      const filled = applyFieldDefaults(form.fields, answers);
      const submitData = aiChatClosed
        ? markWithoutAi(form.fields.filter((field) => isFieldVisible(field, answers)), filled)
        : filled;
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
              ...splitCarried(submitData),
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
      loadAnswerKey(form);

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
          [row, ...myRows.filter((r) => r._id !== row._id)],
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
      if (!seats.showRejection(err)) ALERT_ERROR(err);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
      refreshCounterCounts(form); // 내거나 거절된 뒤 남은 자리를 다시 읽는다(#2625)
      seats.refresh();
    }
  };

  // madeRow: 챗봇이 방금 만든 임시 저장 응답. 쓰던 답을 그 응답에 담고 쓰는 자리를 옮긴다(#2702).
  const saveDraft = async (madeRow?: TAltSheetRow, dataNow = data) => {
    if (!form) return;
    setIsSavingDraft(true);
    try {
      const saveData = applyFieldDefaults(form.fields, await withEditorAnswers(dataNow));
      const draftRow = madeRow || (myRow && isDraftSheetRow(myRow) ? myRow : null);
      const saved = await responseGuard.save(draftRow, (extra) =>
        AltSheetRowAPI.CAltSheetRowDraft({
          data: {
            form: form._id,
            ...splitCarried(saveData),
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
      editorAnswers.moveTo(writeSlotOf("compose", false, row));
      openWriteSlot({ kind: "row", row }, true); // 방금 저장한 응답을 그대로 연다(#2622)
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleSaveDraft = () => saveDraft();
  const saveByKey = !examSettings && isComposeMode && canShowSaveDraft ? () => void (composeDirty && !isSavingDraft && !isSubmitting && handleSaveDraft()) : undefined;
  useSaveKey(saveByKey);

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
      seats.clearNotice();
      clearSavedLocalDrafts(currentUser?._id, form._id, []);
      editorAnswers.clear();
      openWriteSlot(firstWriteSlot(myRows), true);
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
    if (!window.confirm(isDraft ? t("renderer.confirm.deleteDraft") : t("renderer.confirm.deleteResponse"))) return;

    try {
      await AltSheetRowAPI.DAltSheetRow({ params: { _id: row._id } });
      seats.refresh(); // 지운 예약의 자리가 다시 비었다
      const nextRows = myRows.filter((r) => r._id !== row._id);
      setMyRows(nextRows);
      setMyRow(null);
      setIsSubmitted(false);
      setEditingSubmitted(false);
      const nextSubmitted = sortSubmittedRows(nextRows);
      if (isDraft) {
        openWriteSlot(firstWriteSlot(nextRows), true);
      } else if (nextSubmitted.length > 0) {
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
  /* ── 필드 렌더 ── */
  const renderField = (field: TAltFormField, disabled: boolean) => {
    const value = data[field._id] ?? "";
    if (field.deposit) {
      return <DepositChoice field={field} value={value} disabled={disabled} onChange={(next) => setValue(field._id, next)} />;
    }
    const seatChoice = disabled ? null : seats.choiceOf(field);
    if (seatChoice) {
      return (
        <SignupChoice
          fieldId={field._id}
          label={field.label}
          items={seatChoice.items}
          hint={seatChoice.hint}
          limit={seats.limit}
          value={value}
          disabled={disabled}
          onChange={(next) => setValue(field._id, next)}
        />
      );
    }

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
          <FormAiChatAnswer
            closed={aiChatClosed}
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
                        ...splitCarried(saveData),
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
        if (isTableField(field) && readTable(docValue)) {
          return (
            <div className={style.docResponseField}>
              <TableAnswer field={field} value={docValue} onChange={(md) => setValue(field._id, md)} />
              {resources}
            </div>
          );
        }
        return (
          <div className={`${style.docResponseField} ${writesPaper ? outputStyle.sheet : ""}`}>
            <MarkdownEditor
              pageViewDefault={writesPaper}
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
        if (isCalculated(field, form?.fields || [], data)) {
          return (
            <output className={answerStyle.calculated}>
              {value === "" || value === undefined ? "" : Number(value).toLocaleString("en-US")}
              <small>{t("table.auto")}</small>
            </output>
          );
        }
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
        const hasTimeWindow = hasDateWindow(v);
        // 시간 윈도우: 현재 시각으로 선택 가능한 날짜 목록(formDates.ts — 화면 시각)
        const selectableDates = selectableDayKeys(v);
        const selectableSet = new Set(selectableDates);

        // min/max 적용
        let effectiveMin = v.minDate || "";
        let effectiveMax = v.maxDate || "";
        if (hasTimeWindow && selectableDates.length > 0) {
          effectiveMin = selectableDates[0];
          effectiveMax = selectableDates[selectableDates.length - 1];
        }

        const isDateDisabled = hasTimeWindow && selectableDates.length === 0;
        const dateSeats = seats.seatsOf(field);

        const handleDateChange = (dateStr: string) => {
          const outOfRange = dateStr ? dateRangeError(dateStr, v.minDate, v.maxDate) : null;
          if (outOfRange) return setErrors((p) => ({ ...p, [field._id]: t(outOfRange.key, { date: outOfRange.date }) }));
          if (dateStr && allowedDays && allowedDays.length < 7) {
            if (!allowedDays.includes(dayKeyWeekday(dateStr))) {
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
            {typeof value === "string" && dateSeats[value] && <SeatBadge {...dateSeats[value]} />}
            {allowedDays && allowedDays.length < 7 && (
              <div style={{ fontSize: "11px", color: "var(--text-color-2)", marginTop: "2px" }}>
                {t("renderer.date.daysOnly", {
                  days: [0, 1, 2, 3, 4, 5, 6].filter((i) => allowedDays.includes(i)).map(weekdayLabel).join(", "),
                })}
              </div>
            )}
            {hasTimeWindow && (
              <div style={{ fontSize: "11px", color: isDateDisabled ? "var(--status-error-text)" : "var(--text-color-2)", marginTop: "2px" }}>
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
        const mHasWindow = hasDateWindow(mv);

        // 사전 등록 자리에는 날짜가 하나씩 글자로 저장된다(#2662)
        const selected: string[] = Array.isArray(value) ? value : value ? [String(value)] : [];
        const daySeats = seats.seatsOf(field);

        // 시간 윈도우 선택 가능 날짜 계산 (date case와 동일 로직)
        const mSelectableSet = new Set<string>(selectableDayKeys(mv));

        const handleAddDate = (dateStr: string) => {
          if (!dateStr || selected.includes(dateStr)) return;
          const outOfRange = dateRangeError(dateStr, mv.minDate, mv.maxDate); // 시작·끝 밖은 넣을 때 그 칸에 알린다(#2623)
          if (outOfRange) return setErrors((p) => ({ ...p, [field._id]: t(outOfRange.key, { date: outOfRange.date }) }));
          if (mAllowedDays && mAllowedDays.length < 7) {
            if (!mAllowedDays.includes(dayKeyWeekday(dateStr))) {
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
          return mv.minDate && mv.maxDate ? dayKeysBetween(mv.minDate, mv.maxDate) : [];
        })();

        const DAY_LABELS = [0, 1, 2, 3, 4, 5, 6].map(weekdayLabel);

        const getDatesForDay = (dayIndex: number) =>
          dayPool.filter((d) => dayKeyWeekday(d) === dayIndex);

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
                    {dayKeyLabel(d)}
                    {daySeats[d] && <SeatBadge {...daySeats[d]} />}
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
              <div style={{ fontSize: "11px", color: mSelectableDates.length === 0 ? "var(--status-error-text)" : "var(--text-color-2)", marginTop: "2px" }}>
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

      case "select":
        return (
          <select
            className={style.selectInput}
            value={value}
            onChange={(e) => setValue(field._id, e.target.value)}
            disabled={disabled}
          >
            <option value="">{t("renderer.input.select")}</option>
            {(field.options || []).map((opt, i) => (
              <option key={i} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        );

      case "radio":
        return (
          <div>
            {(field.options || []).map((opt, i) => (
              <label key={i} className={style.choiceOption}>
                <input
                  type="radio"
                  name={`field-${field._id}`}
                  value={opt}
                  checked={value === opt}
                  onChange={() => setValue(field._id, opt)}
                  disabled={disabled}
                />
                {opt}
              </label>
            ))}
          </div>
        );

      case "checkbox":
      case "multiSelect": {
        // 보기 없는 체크 하나(「함께 읽었습니다」). 보기가 있으면 여럿 고르기와 같다
        if (field.type === "checkbox" && !field.options?.length)
          return <TickField checked={Boolean(value)} disabled={disabled} onChange={(next) => setValue(field._id, next)} />;
        const selected: string[] = Array.isArray(value) ? value : [];
        return (
          <MultiSelectField
            fieldId={field._id}
            options={field.options || []}
            selected={selected}
            seats={seats.seatsOf(field)}
            disabled={disabled}
            plain={Boolean(form?.settings.quizMode)}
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

      case "userSelect":
        return <PersonAnswer board={board} formId={formId} field={field} value={value || undefined} disabled={disabled} onChange={(person) => setValue(field._id, person)} />;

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
              placeNewGroupSteps(getApprovalLineSteps(field), result.steps),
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
        if (editorOf(field)) {
          return (
            <>
              {disabled ? (
                <FormFileAnswerList items={value || []} onPreview={setPreviewFile} />
              ) : (
                <EditorAnswerField
                  field={field}
                  value={value}
                  answers={editorAnswers}
                  onSave={saveByKey}
                  keep={{ userId: currentUser?._id, place: answerDraftPlace(form!._id, myRow?._id, field._id) }}
                  onEdit={() => {
                    if (isComposeMode) setComposeDirty(true);
                    responseGuard.noteUserEdit();
                  }}
                  renderDocument={(props) => (
                    <MarkdownEditor {...props} placeholder={t("renderer.input.template")} minHeight="220px" onImageUpload={handleEditorImageUpload} />
                  )}
                />
              )}
              <FieldDocResources attachments={extraFilesOf(field)} links={field.links} onPreview={setPreviewFile} />
            </>
          );
        }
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
                <DriveAttach className={style.docLinkAdd} boardId={board._id} max={1} onFiles={([file]) => handleFileSelect(file)} />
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
  const outputProps = {
    output: output!,
    fields: form.fields,
    data: reading ? activeRow?.data ?? data : data,
    submitter: activeRow?._respondentName || currentUser?.userName,
    submitterClass: reading ? activeRow?._respondentClass : currentRegistration,
    submittedAt: reading ? activeRow?._submittedAt : null,
  };

  const saveDraftAction: TResponseAction = {
    key: "save",
    icon: "save",
    label: isSavingDraft ? t("renderer.action.saving") : t("renderer.action.saveDraft"),
    shortLabel: isSavingDraft ? t("renderer.action.saving") : t("renderer.action.saveDraft"),
    onClick: handleSaveDraft,
    disabled: !composeDirty || isSavingDraft || isSubmitting,
  };
  const submitAction: TResponseAction = {
    key: "submit",
    icon: "send",
    label: isSubmitting ? t("renderer.action.submitting") : submitLabel,
    shortLabel: isSubmitting ? t("renderer.action.submittingShort") : t("renderer.submit.base"),
    onClick: handleSubmit,
    disabled: isSubmitting || isSavingDraft,
    primary: true,
  };
  const deleteAction = (label = t("renderer.action.delete")): TResponseAction => ({
    key: "delete",
    icon: "delete",
    label,
    shortLabel: t("renderer.action.delete"),
    onClick: handleWithdraw,
    disabled: isSubmitting,
  });

  // 「새로 작성」(브라우저 초안 지우기) 단추의 말: 넓은 화면 작업 막대와 좁은 화면 단추가 같이 쓴다(#2516: 좁은 화면은 첫 누름 뒤에도 「새로 작성」이라 두 번째 누름에 경고 없이 지워졌다).
  const withdrawArmed = isLocalDraftItem && resetArmed;
  const withdrawWords = !isLocalDraftItem
    ? { title: t("renderer.action.deleteDraft"), short: t("renderer.action.delete"), icon: "delete" as const }
    : withdrawArmed
      ? { title: t("renderer.action.resetConfirm"), short: t("renderer.action.resetConfirmShort"), icon: "delete" as const }
      : { title: t("renderer.action.startOver"), short: t("renderer.action.startOver"), icon: "note_add" as const };
  // 지금 못 쓰는 단추는 빼지 않고 끈다. 빠지면 「제출」·「삭제」가 방금 누른 자리로 와서, 빠르게 두 번 누르면 빈 응답이 제출됐다(#2651).
  const responseActions: TResponseAction[] = [];
  if (isComposeMode) {
    const nothingToReset = isLocalDraftItem && !hasLocalBannerContent;
    if (canShowSaveDraft) responseActions.push(saveDraftAction);
    if (!nothingToReset || canShowSaveDraft || canShowSubmit) {
      responseActions.push({ ...deleteAction(withdrawWords.title), icon: withdrawWords.icon, shortLabel: withdrawWords.short, disabled: isSubmitting || nothingToReset });
    }
    if (canShowSubmit) responseActions.push(submitAction);
  } else if (editingSubmitted) {
    responseActions.push({
      key: "cancel",
      icon: "close",
      label: t("renderer.action.cancel"),
      shortLabel: t("renderer.action.cancel"),
      onClick: () => openReview(reviewIndex),
    });
    if (isSubmitted && myRow) responseActions.push(deleteAction());
    if (canShowSubmit) responseActions.push(submitAction);
  } else {
    if (canEditReviewRow) {
      responseActions.push({
        key: "edit",
        icon: "edit",
        label: t("renderer.action.edit"),
        shortLabel: t("renderer.action.editShort"),
        onClick: editCurrentResponse,
        disabled: isSubmitting,
      });
      responseActions.push(deleteAction(t("renderer.action.deleteResponse")));
    }
    if (canComposeMultiple) {
      responseActions.push({
        key: "reuse",
        icon: "content_copy",
        label: t("renderer.action.reuse"),
        shortLabel: t("renderer.action.reuseShort"),
        onClick: reuseCurrentResponse,
      });
    } else if (canEditReviewRow) {
      responseActions.push({ ...submitAction, disabled: true }); // 방금 누른 「제출」 자리에 「삭제」가 오지 않게
    }
  }
  const railActions = isComposeMode ? [importer.action, ...responseActions] : responseActions;
  const leaveForm = () => responseGuard.confirmLeave() && onBack();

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

  // 낼 수 있는 동안에는 목록과 같은 남은 시간을 보인다(요일마다면 고른 회차의 마감)
  const roundCloseAt = openOccurrences.find((occ) => occ.key === selectedOccurrenceKey)?.windowEnd.toISOString();
  const dueAt = canShowSubmit ? roundCloseAt || form.settings.closeAt : null;
  const headBadges = (requiredBadge || getDeadlineRemainingLabel(dueAt)) && (
    <>
      {requiredBadge}
      <DeadlineLabel closeAt={dueAt} />
    </>
  );

  // 새 디자인: 왼쪽 목차 — 내 응답(제출본·작성 중) + 질문 목록과 필수 진행
  const questionFields = respondentFields.filter((f) => f.type !== "content");
  const questionNumbers = new Map(
    questionFields.map((f, i) => [f._id, i + 1] as const)
  );
  const isAnswered = (f: TAltFormField) =>
    (f.type === "aiChat" && aiChatClosed) || editorAnswers.isEdited(f._id) || isFieldAnswered(f, data[f._id]);
  const requiredQuestions = questionFields.filter((f) => f.required);
  const requiredAnswered = requiredQuestions.filter((f) =>
    isAnswered(f)
  ).length;

  const outlineSubmitted: TOutlineResponse[] = [];
  const outlineWriting: TOutlineResponse[] = [];
  if (canShowSubmitted) {
    const submittedLabels = submittedOutlineLabels(submittedRows);
    submittedRows.forEach((row, i) => {
      const rejected = isApprovalRejected(row, form?.fields);
      outlineSubmitted.push({
        key: `submitted-${row._id ?? i}`,
        label: submittedLabels[i],
        tag: rejected ? t("approvalView.status.rejected") : t("renderer.outline.submittedTag"),
        tagKind: rejected ? "rejected" : "done",
        active: isReviewMode && reviewIndex === i,
        onClick: () => openReview(i),
      });
    });
  }
  inProgressItems.forEach((item, i) => {
    const active = isComposeMode && navIndex === i;
    if (item.kind === "local" && nothingLeftToWrite && !active) return;
    outlineWriting.push({
      key: item.kind === "local" ? "local" : `draft-${item.row._id ?? i}`,
      label:
        item.kind === "local"
          ? t("renderer.outline.newResponse")
          : t("renderer.outline.draftAt", { date: formatMonthDay(item.row._updatedAt) }),
      tag: active ? t("renderer.outline.writing") : item.kind === "row" ? t("renderer.outline.draft") : undefined,
      tagKind: active ? "writing" : "draft",
      active,
      onClick: () => openWriteSlot(item),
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
            const answered = isAnswered(field);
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

  if (examSettings && !exam) return null;
  if (exam && examRun.active) {
    return (
      <>
        <ExamScreen
          form={form}
          settings={examSettings!}
          seed={exam.seed}
          fields={respondentFields}
          errors={errors}
          {...examRun}
          renderField={renderField}
          onPreview={setPreviewFile}
          findMissing={findMissingInExam}
          isAnswered={isAnswered}
          onSubmit={() => examRun.finish()}
        />
        <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
      </>
    );
  }
  // 문항이 온 사람(교사, 이미 낸 사람)은 아래의 보통 화면을 본다
  if (exam && !isReviewMode && (exam.stage !== "none" || !form.fields.length)) {
    return <ExamStart form={form} exam={exam} settings={examSettings!} busy={examRun.busy} onStart={examRun.start} onBack={onBack} />;
  }

  return (
    <div className={style.rendererContainer}>
      {/* 헤더: 보드 페이지 왼쪽 기준에 맞춤 (중앙 컬럼 밖). 새 디자인은 뒤로와 단추를 위에 붙는 한 줄에 둔다. */}
      {isModernStyle ? (
        <ResponseHead actions={railActions} onBack={leaveForm} />
      ) : (
        <div className={style.builderHeader}>
          <div className={style.builderHeaderLeft}>
            <button type="button" className={style.backBtn} title={t("builder.header.back")} aria-label={t("builder.header.back")} onClick={leaveForm}>
              <Svg type="chevronLeft" width="20px" height="20px" />
            </button>
            <span className={style.rendererHeaderTitle}>{form.title}</span>
            {headBadges}
          </div>
        </div>
      )}

      <div className={`${style.rendererStack} ${isModernStyle ? head.under : ""} ${beside ? outputStyle.beside : ""}`}>
      {isModernStyle && renderOutline()}
      <div className={style.rendererLead}>
      {/* 양식 제목·설명 */}
      <div className={style.rendererHeader}>
        <div className={style.rendererHeaderBody}>
          {isModernStyle && headBadges && (
            <div className={`${style.rendererEyebrow} ${style.noPrint}`}>
              {headBadges}
            </div>
          )}
          <h2 className={style.rendererTitle}>{form.title}</h2>
          <RendererCardFoot form={form}>
            {importer.button(isComposeMode && !isSubmitted)}
          </RendererCardFoot>
        </div>
      </div>

      {!isModernStyle && (isComposeMode || editingSubmitted) &&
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
                  <span>{withSchoolZone(formatOccurrenceStatusLabel(occ), occ.windowEnd)}</span>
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
            disabled={navIndex <= 0}
            onClick={() => goListRow(navIndex - 1)}
            title={isComposeMode ? t("renderer.nav.prevDraft") : t("renderer.nav.prevResponse")}
          >
            <Svg type="chevronLeft" width="18px" height="18px" />
          </button>
          <span className={style.reviewNavCount}>
            {t(isComposeMode ? "renderer.nav.draftCount" : "renderer.nav.responseCount", {
              n: navIndex + 1,
              total: (isComposeMode ? inProgressItems : listRows).length,
            })}
          </span>
          <button
            type="button"
            className={style.reviewNavBtn}
            disabled={
              navIndex >=
              (isComposeMode ? inProgressItems : listRows).length - 1
            }
            onClick={() => goListRow(navIndex + 1)}
            title={isComposeMode ? t("renderer.nav.nextDraft") : t("renderer.nav.nextResponse")}
          >
            <Svg type="chevronRight" width="18px" height="18px" />
          </button>
        </div>
      )}

      </div>
      <div className={style.rendererWithRail}>
      <div className={style.rendererBody}>

      {quizScoreVisible && activeRow && <QuizScoreBanner data={activeRow.data} />}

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
      <SeatNotice notice={seats.notice} />
      {reading && form.settings.next && activeRow && onOpenLinked && (
        <NextCard rowId={activeRow._id} afterApproval={form.settings.next.when === "approved"} onOpen={openLinked} />
      )}
      {(isComposeMode || reading || editingSubmitted) && (
        <CarryCard sources={carry?.sources || []} items={carry?.items || []} from={linkedFrom} editable={isComposeMode && canSubmit} onPick={pickCarried} onOpen={openLinked} />
      )}
      {(showLocalBanner || isServerDraftSlot) && (
        <div className={style.readonlyBanner}>
          <div className={style.readonlyBannerText}>
            <strong>
              {isLocalDraftItem
                ? hasLocalBannerContent && !editorAnswers.hasEdits() // 에디터 칸의 답은 저장·제출해야 남는다
                  ? t("renderer.banner.localSaved")
                  : t("renderer.banner.writingNew")
                : composeDirty ? t("renderer.banner.editing") : t("renderer.banner.saved")}
            </strong>
            {isLocalDraftItem && hasLocalBannerContent && !editorAnswers.hasEdits() && lastSavedAt && (
              <span>
                {t("renderer.banner.savedAt", {
                  time: clockLabel(lastSavedAt),
                })}
              </span>
            )}
            {activeRow?._updatedAt && (
              <span>
                {t("renderer.banner.savedOn", { time: formatDateTimeWithWeekday(activeRow._updatedAt) })}
              </span>
            )}
          </div>
          {!isModernStyle && <ResponseBannerActions actions={responseActions} />}
        </div>
      )}

      {isReviewMode && editingSubmitted && (
        <div className={style.readonlyBanner}>
          <div className={style.readonlyBannerText}>
            <strong>{t("renderer.banner.editing")}</strong>
            {reviewSubmittedAt && <span>{t("renderer.banner.submittedAt", { time: reviewSubmittedAt })}</span>}
          </div>
          {!isModernStyle && (
            <div className={`${style.reviewBannerActions} ${style.noPrint} ${style.hideWhenRail}`}>
              <button
                type="button"
                className={style.reviewReuseBtn}
                onClick={() => openReview(reviewIndex)}
              >
                {t("renderer.action.cancel")}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 개별 보기: 안내 카드 (수정·삭제·재사용은 박스 안) */}
      {isReviewMode && !editingSubmitted && (
        <div className={style.readonlyBanner}>
          <div className={style.readonlyBannerText}>
            <strong>
              {canEditReviewRow
                ? t("renderer.banner.canEdit")
                : canComposeMultiple && isApprovalRejected(reviewLockRow, form?.fields)
                  ? t("renderer.banner.rejected")
                : reviewApprovalLocked
                  ? t("renderer.banner.approvalLocked")
                  : t("renderer.banner.locked")}
            </strong>
            {reviewSubmittedAt && <span>{t("renderer.banner.submittedAt", { time: reviewSubmittedAt })}</span>}
          </div>
          {!isModernStyle && <ResponseBannerActions actions={responseActions} />}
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
      {output && reading && <OutputBar view={showsOutput ? "document" : "answers"} onView={setPickedView} paperRef={outputRef} title={form.title} />}
      {output && !reading && !beside && (
        <div className={`${outputStyle.bar} ${style.noPrint}`} style={{ marginBottom: 12 }}>
          <OutputViewSwitch value={showsOutput ? "document" : "answers"} onChange={setPickedView} writing />
        </div>
      )}
      {showsOutput && (
        <div className={outputStyle.desk} ref={outputRef}>
          <ActivityOutputView {...outputProps} onPreview={setPreviewFile} />
        </div>
      )}
      {/* 응답자 필드. 문서를 보는 동안에도 쓰던 칸을 버리지 않게 숨기기만 한다 */}
      <div className={outputStyle.answers} hidden={showsOutput}>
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
                {field.deposit ? (
                  <DepositCard label={field.label} value={field.deposit} />
                ) : (
                  <div className={style.contentFieldBody}>
                    <DocumentView content={field.content || ""} />
                    <FieldDocResources
                      attachments={field.attachments}
                      links={field.links}
                      onPreview={setPreviewFile}
                    />
                  </div>
                )}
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
                {...lock}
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
                {quizScoreVisible && <QuizFieldScore field={field} data={activeRow?.data} />}
                {/* 퀴즈 정답 표시 */}
                {quizAnswerVisible &&
                  field.correctAnswer !== undefined &&
                  field.correctAnswer !== null && (
                    <div className={style.correctAnswerHint}>
                      {t("renderer.quiz.answer", {
                        answer: answerKeyText(field.correctAnswer, { checked: t("builder.quiz.checked"), unchecked: t("builder.quiz.unchecked") }),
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

      </div>

      {form && <OrphanAnswers fields={form.fields} data={orphanRow?.data} />}

      </div>
      {!isModernStyle && <ResponseActionRail actions={railActions} />}
      </div>
      {beside && <OutputPreview {...outputProps} />}
      </div>
      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />
    </div>
  );
};

export default AltFormRenderer;
