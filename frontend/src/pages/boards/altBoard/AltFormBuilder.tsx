import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type DragEvent,
} from "react";
import { answerAfterRemove, answerAfterRename, quizAnswerMissing, toggleCorrectOption } from "./quizAnswerKey";
import { Trans, useTranslation } from "react-i18next";
import i18n from "i18n";
import UserTextTrans from "i18n/UserTextTrans";
import { weekdayLabel } from "i18n/format";
import style from "./altBoard.module.scss";
import { TBoard, TMemberUser } from "types/board";
import {
  TAltForm,
  TAltFormField,
  TAltFormFieldType,
  TAssessmentSettings,
  TDisplayCondition,
  TDisplayConditionOperator,
  TDuplicateCheck,
  TApprovalPersonGroup,
  TFormRubric,
  TGradingMethod,
  TQuizSettings,
} from "types/altForm";
import {
  fieldTypeLabel,
  nextCanvasLabel,
  nextFieldLabel,
} from "./formFieldLabel";
import {
  CANVAS_HTML_STARTER,
  serializeHtmlAppFence,
} from "components/markdown/canvas/canvasModel";
import { applyOptionEnter, applyOptionPaste } from "./optionListEdit";
import { canAuthorFormAiChat } from "./formAiPermission";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useScrollSpy from "hooks/useScrollSpy";
import { sanitizeHttpUrl } from "./formDocLink";
import {
  emptyFormAccess,
  isAccessListCustom,
  selectedIdsFromAccess,
} from "./formAccess";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useRegisterAlterActivity from "hooks/useRegisterAlterActivity";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import Svg from "assets/svg/Svg";
import { MarkdownEditor } from "components/markdown";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import AltSubmissionTracker from "./AltSubmissionTracker";
import {
  WEEKDAY_LABELS_MON_FIRST,
  canEnableWeekdaySchedule,
  defaultWeekdaySchedule,
  estimateWeekdayOccurrenceCount,
  MAX_END_DAY_OFFSET,
  type TWeekdaySchedule,
} from "./weekdaySchedule";
import { toLocalDatetimeString } from "utils/activityDraft";
import {
  parseFormRubricImportText,
  serializeFormRubricsExport,
} from "utils/formRubricJson";
import { objectDownloadAsJson } from "functions/functions";
import FilePreviewModal from "./FilePreviewModal";
import MemberInvitePicker from "./MemberInvitePicker";
import FieldDocResources from "./FieldDocResources";
import { TFormFileRef } from "./formFilePreview";
import { defaultApprovalLine, defaultCirculation, getCirculationConfig, liftNestedCirculationFields } from "utils/approvalLine";
import { sanitizeApprovalGroups } from "utils/formApprovalGroup";
import ApprovalGroupSettings from "./ApprovalGroupSettings";
import type { TApprovalCirculationMode } from "utils/approvalLine";
import ApprovalCirculationPicker, {
  ApprovalUserSearchInput,
  CirculationUserChips,
  approvalCandidatesForForm,
  circulationCandidatesForBoard,
} from "./ApprovalCirculationPicker";
import SettingsHint from "./SettingsHint";
import {
  CONDITION_OPERATORS,
  FIELD_TYPE_GROUPS,
  FIELD_TYPE_ICONS,
  SETTINGS_SECTIONS,
  SYSTEM_VARIABLES,
  TRubricTemplate,
  createRubricFromTemplate,
  defaultOptions,
  fieldDisplayLabel,
  rubricSummaryText,
} from "./formBuilderPresets";
import { formBuilderAlterLabel } from "./boardAlterContext";
import useLeaveGuard, { LEAVE_MESSAGE, leavesTab } from "hooks/useLeaveGuard";
import ConditionOptionSelect from "./ConditionOptionSelect";

const ACCESS_GROUP_IDS = ["manager", "teacher", "student"] as const;

const AccessGroupChips = ({
  value,
  onToggle,
  allowed,
}: {
  value: { manager: boolean; teacher: boolean; student: boolean };
  onToggle: (id: "manager" | "teacher" | "student") => void;
  allowed?: { manager: boolean; teacher: boolean; student: boolean };
}) => (
  <div className={style.formAccessGroups} role="group" aria-label={i18n.t("forms:builder.settings.role")}>
    {ACCESS_GROUP_IDS.map((id) => {
      const enabled = allowed ? allowed[id] : true;
      const selected = enabled && value[id];
      return (
        <button
          key={id}
          type="button"
          className={`${style.formAccessChip} ${
            selected ? style.formAccessChipSelected : ""
          }`}
          aria-pressed={selected}
          disabled={!enabled}
          onClick={() => onToggle(id)}
        >
          {i18n.t(`forms:builder.role.${id}`)}
        </button>
      );
    })}
  </div>
);

type Props = {
  board: TBoard;
  formId?: string;
  onBack: () => void;
  onRespondForm?: (formId: string) => void;
  onCopyFormLink?: (formId: string) => void;
  /** 새 양식 첫 저장 후 ID 반영 (URL·상태 유지) */
  onFormCreated?: (formId: string) => void;
};

const createEmptyField = (
  type: TAltFormFieldType = "text",
  existingFields: TAltFormField[] = []
): TAltFormField => ({
  _id: crypto.randomUUID(),
  label: nextFieldLabel(
    type,
    existingFields.map((f) => f.label)
  ),
  type,
  permission: "respondent",
  visibleToRespondent: false,
  required: false,
  options: ["select", "multiSelect", "radio"].includes(type)
    ? defaultOptions()
    : [],
  content:
    type === "content" || type === "docResponse" || type === "aiChat"
      ? ""
      : undefined,
  attachments:
    type === "content" || type === "docResponse" || type === "aiChat"
      ? []
      : undefined,
  links:
    type === "content" || type === "docResponse" || type === "aiChat"
      ? []
      : undefined,
  approvalLine: type === "approval" ? defaultApprovalLine() : undefined,
  circulation: type === "circulation" ? defaultCirculation() : undefined,
  order: 0,
});

/**
 * 캔버스 항목: 응답 화면에 HTML 코드 캔버스를 보여 주는 안내 문서(content).
 * 본문이 캔버스 한 칸이라 문서 안에 넣던 캔버스를 따로 꺼낸 것과 같다.
 */
const createCanvasField = (
  _type: TAltFormFieldType,
  existingFields: TAltFormField[] = []
): TAltFormField => ({
  ...createEmptyField("content", existingFields),
  label: nextCanvasLabel(existingFields.map((f) => f.label)),
  content: serializeHtmlAppFence(CANVAS_HTML_STARTER),
});

type Settings = {
  allowResubmit: boolean;
  allowMultipleResponses: boolean;
  /** 필수+복수일 때 목표 제출 횟수 */
  requiredResponseCount: number;
  requiredMode: boolean;
  openAt: string;
  closeAt: string;
  weekdaySchedule: TWeekdaySchedule;
  quizMode: boolean;
  quizSettings: TQuizSettings;
  assessmentMode: boolean;
  assessmentSettings: TAssessmentSettings;
  directInputMode: boolean;
  shareResponses: boolean;
  showOwnerFields: boolean;
  showOwnResponse: boolean;
};

const defaultAssessmentSettings = (): TAssessmentSettings => ({
  revealOn: "finalized",
  finalEvaluation: { mode: "both" },
});

const AltFormBuilder = ({
  board,
  formId,
  onBack,
  onRespondForm,
  onCopyFormLink,
  onFormCreated,
}: Props) => {
  const { t } = useTranslation("forms");
  const { AltFormAPI, PostAPI, FileAPI, BoardAPI } = useAPIv2();
  const { currentSchool, currentSeason, currentUser } = useAuth();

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

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState<TAltFormField[]>([]);
  const [settings, setSettings] = useState<Settings>({
    allowResubmit: false,
    allowMultipleResponses: false,
    requiredResponseCount: 2,
    requiredMode: false,
    openAt: "",
    closeAt: "",
    weekdaySchedule: defaultWeekdaySchedule(),
    quizMode: false,
    quizSettings: {
      scoreReveal: "immediately",
      answerReveal: "afterDeadline",
      showWrongMarks: true,
    },
    assessmentMode: false,
    assessmentSettings: defaultAssessmentSettings(),
    directInputMode: false,
    shareResponses: false,
    showOwnerFields: false,
    showOwnResponse: true,
  });
  const canAddAiChat = canAuthorFormAiChat(
    currentSchool,
    currentSeason,
    currentUser?._id
  );
  const [rubrics, setRubrics] = useState<TFormRubric[]>([]);
  const [approvalGroups, setApprovalGroups] = useState<TApprovalPersonGroup[]>(
    []
  );
  const [expandedRubricIds, setExpandedRubricIds] = useState<Set<string>>(
    () => new Set()
  );
  const [showRubricTemplates, setShowRubricTemplates] = useState(false);
  const [rubricDragIndex, setRubricDragIndex] = useState<number | null>(null);
  const [rubricDragOverIndex, setRubricDragOverIndex] = useState<number | null>(
    null
  );
  const [levelDrag, setLevelDrag] = useState<{
    rubricId: string;
    index: number;
  } | null>(null);
  const [levelDragOver, setLevelDragOver] = useState<{
    rubricId: string;
    index: number;
  } | null>(null);
  const rubricTemplateRef = useRef<HTMLDivElement>(null);
  const rubricImportRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(!!formId);
  const [isSaving, setIsSaving] = useState(false);
  const [showTracker, setShowTracker] = useState(false);
  const [currentFormId, setCurrentFormId] = useState(formId);
  const [isDirty, setIsDirty] = useState(false);
  // 저장하지 않고 뒤로·다른 탭·다른 화면으로 가면 묻는다(#2583: 고친 양식이 묻지 않고 사라졌다)
  useLeaveGuard(() => isDirty, true, LEAVE_MESSAGE, leavesTab); const leaveBuilder = () => (!isDirty || window.confirm(LEAVE_MESSAGE)) && onBack();
  /** 비공개(true) / 공개(false). 신규는 비공개 */
  const [isDraft, setIsDraft] = useState(!formId);
  const [restrictMembers, setRestrictMembers] = useState(false);
  const [restrictWriters, setRestrictWriters] = useState(false);
  const [memberGroups, setMemberGroups] = useState(emptyFormAccess().groups);
  const [writerGroups, setWriterGroups] = useState(emptyFormAccess().groups);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [writerIds, setWriterIds] = useState<string[]>([]);
  const [boardMembers, setBoardMembers] = useState<TMemberUser[]>(
    () => board.circulationCandidates || []
  );
  const [previewFile, setPreviewFile] = useState<TFormFileRef | null>(null);
  const [uploadingContentField, setUploadingContentField] = useState<
    string | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const savedSnapshotRef = useRef<string | null>(null);

  // Google Forms style: active field (expanded) + builder tab
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const [expandedField, setExpandedField] = useState<string | null>(null);
  const [builderTab, setBuilderTab] = useState<"form" | "settings">("form");
  const builderBodyRef = useRef<HTMLDivElement>(null);
  const isModernStyle = useTheme().designStyle === "modern";
  /** 새 디자인 목차에서 고른 곳 — 탭이 바뀌어 그려진 뒤 그리로 스크롤 */
  const [outlineTarget, setOutlineTarget] = useState<{
    kind: "field" | "settings";
    key: string;
  } | null>(null);
  /** 새 디자인 목차: 스크롤에 맞춰 지금 보이는 항목·설정 칸을 강조 */
  const outlineSpyIds = useMemo(
    () =>
      builderTab === "form"
        ? fields.map((f) => f._id)
        : [...SETTINGS_SECTIONS],
    [builderTab, fields]
  );
  const [outlineSpyId, spyOutlineTo] = useScrollSpy({
    ids: outlineSpyIds,
    attr: builderTab === "form" ? "data-field-id" : "data-settings-section",
    enabled: isModernStyle,
  });
  /** 필드 추가/복제 후 새 카드로 스크롤 */
  const shouldScrollToActiveRef = useRef(false);
  /** Enter·붙여넣기 후 옵션 입력칸 포커스 */
  const pendingOptionFocusRef = useRef<{
    fieldId: string;
    optionIndex: number;
  } | null>(null);

  useRegisterAlterActivity({
    enabled: !isLoading,
    label: formBuilderAlterLabel(board?.name),
    boardId: board?._id,
    boardName: board?.name,
    formId,
    getActivity: () => ({
      title,
      description,
      fields,
      settings,
      rubrics,
      restrictMembers,
      restrictWriters,
      memberGroups,
      writerGroups,
    }),
    setTitle,
    setDescription,
    setFields,
    setSettings,
    setRubrics,
    applyAccess: (access) => {
      if (access.members === "board") {
        setRestrictMembers(false);
      } else if (access.members) {
        setRestrictMembers(true);
        setMemberGroups(access.members.groups);
      }
      if (access.writers === "board") {
        setRestrictWriters(false);
      } else if (access.writers) {
        setRestrictWriters(true);
        setWriterGroups(access.writers.groups);
      }
    },
  });

  const getSnapshot = useCallback(
    (
      next?: Partial<{
        title: string;
        description: string;
        fields: TAltFormField[];
        settings: Settings;
        rubrics: TFormRubric[];
        approvalGroups: TApprovalPersonGroup[];
      }>
    ) =>
      JSON.stringify({
        title: (next?.title ?? title).trim(),
        description: (next?.description ?? description).trim(),
        fields: next?.fields ?? fields,
        settings: next?.settings ?? settings,
        rubrics: next?.rubrics ?? rubrics,
        approvalGroups: next?.approvalGroups ?? approvalGroups,
        restrictMembers,
        restrictWriters,
        memberGroups,
        writerGroups,
        memberIds,
        writerIds,
      }),
    [
      title,
      description,
      fields,
      settings,
      rubrics,
      approvalGroups,
      restrictMembers,
      restrictWriters,
      memberGroups,
      writerGroups,
      memberIds,
      writerIds,
    ]
  );

  // Click outside field card / add toolbar → deactivate
  // Popup·검색 목록은 body 포탈/fixed라 필드 카드 밖처럼 보이므로 제외
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        !target.closest("[data-field-card]") &&
        !target.closest("[data-field-toolbar]") &&
        !target.closest("[data-editor-popup]") &&
        !target.closest("[data-user-search-dropdown]")
      ) {
        setActiveFieldId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    // 첫 임시 저장 후 부모가 formId를 넘길 때: 이미 편집 중이면 재조회 생략
    if (formId && formId === currentFormId) {
      return;
    }
    setCurrentFormId(formId);
    if (!formId) setIsDraft(true);
  }, [formId]);

  /**
   * 서버에서 읽은 활동을 화면 상태로 옮긴다.
   * keepLocal(#766): Alter가 확인 카드로 공개 여부·마감 같은 설정을 바꾸면 저장은 되지만, 열린 편집 화면은
   * 새로고침 전까지 옛 값을 보였고 그 값을 다시 저장하면 방금 바꾼 값이 되돌아갈 수 있었다.
   * 다시 읽을 때 서버에서 바뀐 항목만 옮기고 사용자가 저장하지 않은 편집은 지킨다.
   */
  const applyLoadedForm = (
    form: TAltForm,
    { keepLocal = false }: { keepLocal?: boolean } = {}
  ) => {
    const nextSettings: Settings = {
      allowResubmit: form.settings.allowResubmit,
      allowMultipleResponses: form.settings.allowMultipleResponses || false,
      requiredResponseCount:
        form.settings.requiredResponseCount &&
        form.settings.requiredResponseCount >= 1
          ? Math.floor(form.settings.requiredResponseCount)
          : 2,
      requiredMode: form.settings.requiredMode === true,
      openAt: form.settings.openAt
        ? toLocalDatetimeString(new Date(form.settings.openAt))
        : "",
      closeAt: form.settings.closeAt
        ? toLocalDatetimeString(new Date(form.settings.closeAt))
        : "",
      weekdaySchedule: form.settings.weekdaySchedule?.enabled
        ? {
            enabled: true,
            daysOfWeek: Array.isArray(form.settings.weekdaySchedule.daysOfWeek)
              ? form.settings.weekdaySchedule.daysOfWeek.map(Number)
              : defaultWeekdaySchedule().daysOfWeek,
            startTime:
              form.settings.weekdaySchedule.startTime ||
              defaultWeekdaySchedule().startTime,
            endTime:
              form.settings.weekdaySchedule.endTime ||
              defaultWeekdaySchedule().endTime,
            endDayOffset:
              Number.isInteger(form.settings.weekdaySchedule.endDayOffset)
                ? Math.max(
                    0,
                    Math.min(
                      MAX_END_DAY_OFFSET,
                      form.settings.weekdaySchedule.endDayOffset ?? 0
                    )
                  )
                : 0,
          }
        : defaultWeekdaySchedule(),
      quizMode: form.settings.quizMode || false,
      quizSettings: form.settings.quizSettings || {
        scoreReveal: "immediately",
        answerReveal: "afterDeadline",
        showWrongMarks: true,
      },
      assessmentMode: form.settings.assessmentMode || false,
      assessmentSettings: defaultAssessmentSettings(),
      directInputMode: form.settings.directInputMode || false,
      shareResponses: form.settings.shareResponses || false,
      showOwnerFields: form.settings.showOwnerFields || false,
      showOwnResponse: form.settings.showOwnResponse !== false,
    };
    const nextRubrics = form.rubrics || [];
    const nextApprovalGroups = sanitizeApprovalGroups(form.approvalGroups);
    const migratedFields = liftNestedCirculationFields(form.fields || []);
    const membersCustom = isAccessListCustom(form.members);
    const writersCustom = isAccessListCustom(form.writers);
    const server = {
      title: form.title.trim(),
      description: (form.description || "").trim(),
      fields: migratedFields,
      settings: nextSettings,
      rubrics: nextRubrics,
      approvalGroups: nextApprovalGroups,
      restrictMembers: membersCustom,
      restrictWriters: writersCustom,
      memberGroups: form.members?.groups || emptyFormAccess().groups,
      writerGroups: form.writers?.groups || emptyFormAccess().groups,
      memberIds: selectedIdsFromAccess(form.members),
      writerIds: selectedIdsFromAccess(form.writers),
    };
    // keepLocal: 마지막으로 읽은 값과 서버 값이 다른 항목만 옮긴다. 그 밖의 항목은 저장하지 않은 내 편집을 둔다.
    const before: Partial<Record<keyof typeof server, unknown>> | null =
      keepLocal && savedSnapshotRef.current
        ? JSON.parse(savedSnapshotRef.current)
        : null;
    const take = (key: keyof typeof server) =>
      !before || JSON.stringify(before[key]) !== JSON.stringify(server[key]);
    if (take("title")) setTitle(form.title);
    if (take("description")) setDescription(form.description);
    if (take("fields")) setFields(migratedFields);
    if (take("settings")) setSettings(nextSettings);
    if (take("rubrics")) {
      setRubrics(nextRubrics);
      setExpandedRubricIds(
        nextRubrics.length === 1
          ? new Set([nextRubrics[0].id])
          : new Set()
      );
    }
    if (take("approvalGroups")) setApprovalGroups(nextApprovalGroups);
    if (take("restrictMembers")) setRestrictMembers(membersCustom);
    if (take("restrictWriters")) setRestrictWriters(writersCustom);
    if (take("memberGroups")) setMemberGroups(server.memberGroups);
    if (take("writerGroups")) setWriterGroups(server.writerGroups);
    if (take("memberIds")) setMemberIds(server.memberIds);
    if (take("writerIds")) setWriterIds(server.writerIds);
    setIsDraft(!!form.isDraft);
    setCurrentFormId(form._id);
    savedSnapshotRef.current = JSON.stringify(server);
    if (!keepLocal) setIsDirty(false);
  };

  // Alter가 이 활동을 바꾸면(공개 여부·마감·내용) 열린 편집 화면이 서버 값을 다시 읽는다(#766).
  const alterRefreshRef = useRef<() => void>(() => {});
  alterRefreshRef.current = () => {
    if (!currentFormId || isSaving) return;
    AltFormAPI.RAltForm({ params: { _id: currentFormId } })
      .then(({ form }) => applyLoadedForm(form, { keepLocal: true }))
      .catch(() => {});
  };
  useEffect(
    () => onAlterRefresh("boards", () => alterRefreshRef.current()),
    []
  );

  useEffect(() => {
    if (!formId) {
      // 새 양식: 초기 빈 상태를 기준 스냅샷으로
      if (savedSnapshotRef.current === null) {
        savedSnapshotRef.current = getSnapshot();
        setIsDirty(false);
      }
      return;
    }
    // 방금 생성해 currentFormId가 이미 같으면 스킵 (깜빡임·메뉴 전환 방지)
    if (formId === currentFormId && savedSnapshotRef.current !== null) {
      return;
    }
    setIsLoading(true);
    AltFormAPI.RAltForm({ params: { _id: formId } })
      .then(({ form }) => {
        applyLoadedForm(form);
        setIsLoading(false);
      })
      .catch((err) => {
        ALERT_ERROR(err);
        onBack();
      });
  }, [formId]);

  // 변경 감지
  useEffect(() => {
    if (isLoading || savedSnapshotRef.current === null) return;
    setIsDirty(getSnapshot() !== savedSnapshotRef.current);
  }, [getSnapshot, isLoading]);

  useEffect(() => {
    if (board.circulationCandidates) {
      setBoardMembers(board.circulationCandidates);
      return;
    }
    BoardAPI.RBoardMemberList({
      params: { _id: board._id },
      query: currentSeason?._id ? { season: currentSeason._id } : undefined,
    })
      .then(({ users }) => setBoardMembers(users || []))
      .catch(() => setBoardMembers([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- BoardAPI identity changes
  }, [board._id, board.circulationCandidates, currentSeason?._id]);

  const formWriterDraft = useMemo(
    () =>
      restrictWriters
        ? {
            writers: {
              groups: writerGroups,
              users: boardMembers.filter((m) =>
                writerIds.includes(String(m.user))
              ),
            },
          }
        : { writers: undefined },
    [restrictWriters, writerGroups, boardMembers, writerIds]
  );
  const approvalCandidates = useMemo(
    () => approvalCandidatesForForm(formWriterDraft, board, boardMembers),
    [formWriterDraft, board, boardMembers]
  );

  useEffect(() => {
    if (!restrictMembers) return;
    setWriterIds((prev) => prev.filter((id) => memberIds.includes(id)));
  }, [restrictMembers, memberIds]);

  // 요일마다: 기간·요일 기준 예상 회차로 목표 제출 횟수 자동 반영
  useEffect(() => {
    if (isLoading) return;
    if (
      !settings.weekdaySchedule.enabled ||
      !canEnableWeekdaySchedule(settings)
    ) {
      return;
    }
    const est = estimateWeekdayOccurrenceCount({
      allowResubmit: settings.allowResubmit,
      requiredMode: settings.requiredMode,
      allowMultipleResponses: settings.allowMultipleResponses,
      openAt: settings.openAt
        ? new Date(settings.openAt).toISOString()
        : undefined,
      closeAt: settings.closeAt
        ? new Date(settings.closeAt).toISOString()
        : undefined,
      weekdaySchedule: settings.weekdaySchedule,
    });
    if (est == null || est < 1) return;
    setSettings((s) =>
      s.requiredResponseCount === est
        ? s
        : { ...s, requiredResponseCount: est }
    );
  }, [
    isLoading,
    settings.weekdaySchedule.enabled,
    settings.weekdaySchedule.daysOfWeek.join(","),
    settings.weekdaySchedule.startTime,
    settings.weekdaySchedule.endTime,
    settings.requiredMode,
    settings.allowMultipleResponses,
    settings.openAt,
    settings.closeAt,
  ]);

  /**
   * @param visibility keep=현재 상태 유지, private=비공개, public=공개
   */
  const handleSave = async (visibility: "keep" | "private" | "public") => {
    if (!title.trim()) {
      alert(t("builder.alert.titleRequired"));
      return;
    }
    const noKey = settings.quizMode && visibility === "public" ? quizAnswerMissing(fields) : []; // 정답 없는 문항은 공개 전에 짚는다(#2621)
    if (noKey.length && !window.confirm(t("builder.quiz.missingConfirm", { names: noKey.join(", ") }))) return;
    if (
      settings.weekdaySchedule.enabled &&
      canEnableWeekdaySchedule(settings)
    ) {
      if (settings.weekdaySchedule.daysOfWeek.length === 0) {
        alert(t("builder.alert.weekdayPick"));
        return;
      }
      const offset = Number(settings.weekdaySchedule.endDayOffset);
      if (!Number.isInteger(offset) || offset < 0 || offset > 14) {
        alert(t("builder.alert.weekdayDays"));
        return;
      }
      const [sh, sm] = settings.weekdaySchedule.startTime
        .split(":")
        .map(Number);
      const [eh, em] = settings.weekdaySchedule.endTime.split(":").map(Number);
      if (!Number.isFinite(sh) || !Number.isFinite(eh)) {
        alert(t("builder.alert.weekdayTimeFormat"));
        return;
      }
      if (offset === 0 && eh * 60 + em <= sh * 60 + sm) {
        alert(t("builder.alert.weekdayTimeOrder"));
        return;
      }
    }

    setIsSaving(true);
    try {
      const asDraft =
        visibility === "keep" ? isDraft : visibility === "private";
      const data = {
        title: title.trim(),
        description: description.trim(),
        fields: fields.map((f, i) => ({ ...f, order: i })),
        rubrics: settings.assessmentMode ? rubrics : [],
        approvalGroups: sanitizeApprovalGroups(approvalGroups),
        settings: {
          allowResubmit: settings.allowResubmit,
          allowMultipleResponses: settings.allowMultipleResponses,
          requiredMode: settings.requiredMode,
          requiredResponseCount:
            settings.requiredMode && settings.allowMultipleResponses
              ? Math.max(1, Math.floor(settings.requiredResponseCount) || 1)
              : undefined,
          openAt: settings.openAt ? new Date(settings.openAt).toISOString() : undefined,
          closeAt: settings.closeAt ? new Date(settings.closeAt).toISOString() : undefined,
          weekdaySchedule:
            settings.weekdaySchedule.enabled &&
            canEnableWeekdaySchedule(settings)
              ? {
                  enabled: true,
                  daysOfWeek: settings.weekdaySchedule.daysOfWeek,
                  startTime: settings.weekdaySchedule.startTime,
                  endTime: settings.weekdaySchedule.endTime,
                  endDayOffset: Math.max(
                    0,
                    Math.min(14, Number(settings.weekdaySchedule.endDayOffset) || 0)
                  ),
                }
              : {
                  enabled: false,
                  daysOfWeek: [],
                  startTime: "",
                  endTime: "",
                  endDayOffset: 0,
                },
          quizMode: settings.quizMode,
          quizSettings: settings.quizMode ? settings.quizSettings : undefined,
          assessmentMode: settings.assessmentMode,
          assessmentSettings: settings.assessmentMode
            ? {
                revealOn: "finalized" as const,
                finalEvaluation: { mode: "both" as const },
              }
            : undefined,
          directInputMode: settings.directInputMode,
          shareResponses: settings.shareResponses,
          showOwnerFields: settings.showOwnerFields,
          showOwnResponse: settings.showOwnResponse,
        },
        isDraft: asDraft,
        season: currentSeason?._id,
        members: restrictMembers
          ? {
              groups: memberGroups,
              users: boardMembers.filter((m) =>
                memberIds.includes(String(m.user))
              ),
            }
          : emptyFormAccess(),
        writers: restrictWriters
          ? {
              groups: restrictMembers
                ? {
                    manager: writerGroups.manager && memberGroups.manager,
                    teacher: writerGroups.teacher && memberGroups.teacher,
                    student: writerGroups.student && memberGroups.student,
                  }
                : writerGroups,
              users: boardMembers.filter((m) => {
                const id = String(m.user);
                if (!writerIds.includes(id)) return false;
                if (restrictMembers && !memberIds.includes(id)) return false;
                return true;
              }),
            }
          : emptyFormAccess(),
      };

      if (currentFormId) {
        await AltFormAPI.UAltForm({ params: { _id: currentFormId }, data });
      } else {
        const { form } = await AltFormAPI.CAltForm({
          data: { ...data, board: board._id },
        });
        setCurrentFormId(form._id);
        onFormCreated?.(form._id);
      }

      setIsDraft(asDraft);
      savedSnapshotRef.current = getSnapshot({
        title: data.title,
        description: data.description,
        fields: data.fields,
        settings,
        rubrics: data.rubrics,
        approvalGroups: data.approvalGroups,
      });
      setIsDirty(false);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSaving(false);
    }
  };

  const requestDelete = () => {
    if (!currentFormId || !isDraft) {
      alert(t("builder.alert.deleteNeedsUnpublish"));
      return;
    }
    setShowDeleteConfirm(true);
  };

  const handleDeleteConfirm = async () => {
    if (!currentFormId || !isDraft) return;
    setIsDeleting(true);
    try {
      await AltFormAPI.DAltForm({ params: { _id: currentFormId } });
      setShowDeleteConfirm(false);
      onBack();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsDeleting(false);
    }
  };

  // ─── Field operations ───

  const getAddFieldInsertIndex = () => {
    if (!activeFieldId) return fields.length;
    const idx = fields.findIndex((f) => f._id === activeFieldId);
    return idx >= 0 ? idx + 1 : fields.length;
  };

  const addFieldAtIndex = (
    index: number,
    type: TAltFormFieldType = "text",
    build: (
      type: TAltFormFieldType,
      existing: TAltFormField[]
    ) => TAltFormField = createEmptyField
  ) => {
    const newField = build(type, fields);
    if (settings.directInputMode) {
      newField.permission = "owner";
    }
    const next = [...fields];
    next.splice(index, 0, newField);
    setFields(next);
    setActiveFieldId(newField._id);
    shouldScrollToActiveRef.current = true;
  };

  const addFieldOfType = (type: TAltFormFieldType = "text") => {
    addFieldAtIndex(getAddFieldInsertIndex(), type);
  };

  /** 캔버스: 코드 캔버스 한 칸만 든 안내 문서 항목을 바로 만든다 */
  const addCanvasField = () => {
    addFieldAtIndex(getAddFieldInsertIndex(), "content", createCanvasField);
  };

  const duplicateField = (index: number) => {
    const original = fields[index];
    const copy: TAltFormField = {
      ...JSON.parse(JSON.stringify(original)),
      _id: crypto.randomUUID(),
    };
    const next = [...fields];
    next.splice(index + 1, 0, copy);
    setFields(next);
    setActiveFieldId(copy._id);
    shouldScrollToActiveRef.current = true;
  };

  const updateField = (index: number, partial: Partial<TAltFormField>) => {
    setFields((prev) =>
      prev.map((f, i) => (i === index ? { ...f, ...partial } : f))
    );
  };

  const removeField = (index: number) => {
    const label = fields[index]?.label?.trim() || t("builder.alert.thisField");
    if (
      !window.confirm(
        t("builder.alert.fieldDeleteConfirm", { label })
      )
    ) {
      return;
    }
    const removedId = fields[index]._id;
    setFields((prev) => prev.filter((_, i) => i !== index));
    if (activeFieldId === removedId) setActiveFieldId(null);
  };

  const reorderField = (from: number, to: number) => {
    setFields((prev) => {
      if (from < 0 || from >= prev.length) return prev;
      // to: 삽입 위치 (0…length)
      let insertAt = Math.max(0, Math.min(to, prev.length));
      // 제자리(바로 다음 칸 포함)면 변화 없음
      if (from === insertAt || from === insertAt - 1) return prev;
      const next = [...prev];
      const [item] = next.splice(from, 1);
      if (from < insertAt) insertAt -= 1;
      next.splice(insertAt, 0, item);
      return next;
    });
  };

  const [dragFromIndex, setDragFromIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const dragFromIndexRef = useRef<number | null>(null);
  const suppressCollapseClickRef = useRef(false);

  const getInsertIndex = (e: DragEvent, index: number) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const mid = rect.top + rect.height / 2;
    return e.clientY < mid ? index : index + 1;
  };

  const handleFieldDragStart = (e: DragEvent, index: number) => {
    suppressCollapseClickRef.current = false;
    dragFromIndexRef.current = index;
    setDragFromIndex(index);
    setDragOverIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
    if (e.currentTarget instanceof HTMLElement) {
      e.dataTransfer.setDragImage(
        e.currentTarget.closest("[data-field-card]") || e.currentTarget,
        24,
        16
      );
    }
  };

  const handleFieldDragOver = (e: DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const insertAt = getInsertIndex(e, index);
    if (dragOverIndex !== insertAt) setDragOverIndex(insertAt);
  };

  const handleFieldDrop = (e: DragEvent, index: number) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData("text/plain");
    const from =
      dragFromIndexRef.current ??
      dragFromIndex ??
      parseInt(raw, 10);
    const insertAt = getInsertIndex(e, index);
    if (!Number.isNaN(from)) reorderField(from, insertAt);
    suppressCollapseClickRef.current = true;
    dragFromIndexRef.current = null;
    setDragFromIndex(null);
    setDragOverIndex(null);
  };

  const handleFieldDragEnd = () => {
    if (dragFromIndexRef.current !== null) {
      suppressCollapseClickRef.current = true;
    }
    dragFromIndexRef.current = null;
    setDragFromIndex(null);
    setDragOverIndex(null);
  };

  useEffect(() => {
    if (!showRubricTemplates) return;
    const onDoc = (e: MouseEvent) => {
      if (
        rubricTemplateRef.current &&
        !rubricTemplateRef.current.contains(e.target as Node)
      ) {
        setShowRubricTemplates(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [showRubricTemplates]);

  // 목차에서 고른 항목·설정 칸으로 스크롤
  useEffect(() => {
    if (!outlineTarget) return;
    const { kind, key } = outlineTarget;
    const timer = window.setTimeout(() => {
      const selector =
        kind === "field"
          ? `[data-field-id="${CSS.escape(key)}"]`
          : `[data-settings-section="${CSS.escape(key)}"]`;
      document.querySelector(selector)?.scrollIntoView({
        behavior: "smooth",
        block: kind === "field" ? "center" : "start",
      });
    }, 50);
    return () => window.clearTimeout(timer);
  }, [outlineTarget]);

  // 필드 추가·복제 후 새 카드가 보이도록 스크롤 + 라벨 입력 포커스
  useEffect(() => {
    if (!shouldScrollToActiveRef.current || !activeFieldId) return;
    shouldScrollToActiveRef.current = false;
    const id = activeFieldId;
    const scrollTimer = window.setTimeout(() => {
      const row = document.querySelector(
        `[data-field-id="${CSS.escape(id)}"]`
      ) as HTMLElement | null;
      if (!row) return;
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      const labelInput = row.querySelector(
        "input[placeholder]"
      ) as HTMLInputElement | null;
      labelInput?.focus({ preventScroll: true });
    }, 50);
    return () => window.clearTimeout(scrollTimer);
  }, [activeFieldId, fields]);

  useEffect(() => {
    const pending = pendingOptionFocusRef.current;
    if (!pending) return;
    const { fieldId, optionIndex } = pending;
    const focusTimer = window.setTimeout(() => {
      if (pendingOptionFocusRef.current !== pending) return;
      const el = document.querySelector(
        `[data-option-input="${CSS.escape(`${fieldId}:${optionIndex}`)}"]`
      ) as HTMLInputElement | null;
      if (!el) return;
      pendingOptionFocusRef.current = null;
      el.focus();
      el.select();
    }, 0);
    return () => window.clearTimeout(focusTimer);
  }, [fields]);

  const toggleRubricExpanded = (id: string) => {
    setExpandedRubricIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addRubricFromTemplate = (template: TRubricTemplate) => {
    const created = createRubricFromTemplate(template);
    setRubrics((prev) => [...prev, created]);
    setExpandedRubricIds((prev) => {
      const next = new Set(prev);
      // 2개 이상이면 새 것만 펼침
      if (rubrics.length + 1 >= 2) {
        return new Set([created.id]);
      }
      next.add(created.id);
      return next;
    });
    setShowRubricTemplates(false);
  };

  const exportRubrics = () => {
    if (rubrics.length === 0) return;
    objectDownloadAsJson(serializeFormRubricsExport(title, rubrics));
  };

  const importRubrics = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseFormRubricImportText(text);
      setRubrics((prev) => [...prev, ...imported]);
      setExpandedRubricIds(new Set(imported.map((r) => r.id)));
    } catch (err) {
      alert(err instanceof Error ? err.message : t("builder.alert.rubricImportFailed"));
    }
    if (rubricImportRef.current) rubricImportRef.current.value = "";
  };

  const duplicateRubric = (ri: number) => {
    const src = rubrics[ri];
    if (!src) return;
    const copied: TFormRubric = {
      id: crypto.randomUUID(),
      title: t("builder.rubric.copyTitle", { title: src.title || t("builder.rubric.fallbackTitle") }),
      levels: (src.levels || []).map((l) => ({
        id: crypto.randomUUID(),
        label: l.label,
        description: l.description || "",
        points: l.points,
      })),
    };
    setRubrics((prev) => {
      const next = [...prev];
      next.splice(ri + 1, 0, copied);
      return next;
    });
    setExpandedRubricIds(new Set([copied.id]));
  };

  const moveRubric = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0) return;
    setRubrics((prev) => {
      if (from >= prev.length || to >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const moveLevel = (rubricId: string, from: number, to: number) => {
    if (from === to || from < 0 || to < 0) return;
    setRubrics((prev) =>
      prev.map((r) => {
        if (r.id !== rubricId) return r;
        const levels = [...(r.levels || [])];
        if (from >= levels.length || to >= levels.length) return r;
        const [item] = levels.splice(from, 1);
        levels.splice(to, 0, item);
        return { ...r, levels };
      })
    );
  };

  const addOption = (fieldIndex: number) => {
    setFields((prev) =>
      prev.map((f, i) =>
        i === fieldIndex
          ? {
              ...f,
              options: [
                ...(f.options || []),
                t("builder.option", { n: (f.options?.length || 0) + 1 }),
              ],
            }
          : f
      )
    );
  };

  // 보기를 고치거나 지우면 정답도 따라간다(#2621: 옛 보기 글이 정답으로 남아 맞은 답이 오답이 됐다)
  const updateOption = (fieldIndex: number, optionIndex: number, value: string) => {
    setFields((prev) =>
      prev.map((f, i) =>
        i === fieldIndex
          ? { ...f, options: f.options?.map((o, j) => (j === optionIndex ? value : o)), correctAnswer: answerAfterRename(f.correctAnswer, f.options?.[optionIndex] ?? "", value) }
          : f
      )
    );
  };

  const removeOption = (fieldIndex: number, optionIndex: number) => {
    setFields((prev) =>
      prev.map((f, i) =>
        i === fieldIndex
          ? { ...f, options: f.options?.filter((_, j) => j !== optionIndex), correctAnswer: answerAfterRemove(f.correctAnswer, f.options?.[optionIndex] ?? "") }
          : f
      )
    );
  };

  const applyOptionListEdit = (
    fieldIndex: number,
    fieldId: string,
    edit: { options: string[]; focusIndex: number } | null
  ) => {
    if (!edit) return false;
    pendingOptionFocusRef.current = {
      fieldId,
      optionIndex: edit.focusIndex,
    };
    updateField(fieldIndex, { options: edit.options });
    return true;
  };

  const needsOptions = (type: TAltFormFieldType) =>
    ["select", "multiSelect", "radio"].includes(type);

  const isGradable = (type: TAltFormFieldType) =>
    ["select", "radio", "checkbox", "number", "multiSelect"].includes(type);

  // ─── Display condition helpers ───

  const updateDisplayCondition = (
    fieldIndex: number,
    condition: TDisplayCondition
  ) => {
    updateField(fieldIndex, { displayCondition: condition });
  };

  const addCondition = (fieldIndex: number) => {
    const field = fields[fieldIndex];
    const dc: TDisplayCondition = field.displayCondition || {
      enabled: true,
      logic: "and",
      conditions: [],
    };
    dc.enabled = true;
    dc.conditions = [
      ...dc.conditions,
      { fieldId: "", operator: "equals", value: "" },
    ];
    updateDisplayCondition(fieldIndex, { ...dc });
  };

  const updateDuplicateCheck = (
    fieldIndex: number,
    dc: TDuplicateCheck
  ) => {
    updateField(fieldIndex, { duplicateCheck: dc });
  };

  if (isLoading) return null;

  // ─── Render helpers ───

  const MI = ({ icon, size = 20 }: { icon: string; size?: number }) => (
    <span
      className="material-symbols-outlined"
      style={{ fontSize: size, lineHeight: 1 }}
    >
      {icon}
    </span>
  );

  const renderOptionIcon = (type: TAltFormFieldType) => {
    if (type === "radio")
      return (
        <span className={style.optionIcon}>
          <MI icon="radio_button_unchecked" />
        </span>
      );
    if (type === "checkbox" || type === "multiSelect")
      return (
        <span className={style.optionIcon}>
          <MI icon="check_box_outline_blank" />
        </span>
      );
    return (
      <span className={style.optionIcon}>
        <MI icon="arrow_drop_down_circle" />
      </span>
    );
  };

  const renderConditionValueInput = (
    cond: { fieldId: string; operator: string; value: any },
    onChange: (value: any) => void
  ) => {
    if (["isEmpty", "isNotEmpty"].includes(cond.operator)) return null;
    const inputStyle = { fontSize: "12px", padding: "3px 6px", flex: 1 };

    if (cond.fieldId === "_system_date") {
      return (
        <input
          className={style.fieldInput}
          type="date"
          style={inputStyle}
          value={cond.value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    }
    if (cond.fieldId === "_system_time") {
      return (
        <input
          className={style.fieldInput}
          type="time"
          style={inputStyle}
          value={cond.value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    }
    if (cond.fieldId === "_system_day") {
      return (
        <select
          className={style.selectInput}
          style={{ ...inputStyle, width: "60px", flex: "0 0 auto" }}
          value={cond.value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{t("builder.cond.pick")}</option>
          {WEEKDAY_LABELS_MON_FIRST.map(({ day, label }) => (
            <option key={label} value={label}>
              {weekdayLabel(day)}
            </option>
          ))}
        </select>
      );
    }
    const options = fields.find((f) => f._id === cond.fieldId)?.options;
    if (options?.length && ["equals", "notEquals", "contains"].includes(cond.operator)) return <ConditionOptionSelect options={options} value={cond.value} onChange={onChange} className={style.selectInput} style={inputStyle} pick={t("builder.cond.pick")} />;
    return <input className={style.fieldInput} style={inputStyle} value={cond.value ?? ""} placeholder={t("builder.cond.value")} onChange={(e) => onChange(e.target.value)} />;
  };

  const renderConditionEditor = (fieldIndex: number) => {
    const field = fields[fieldIndex];
    const dc = field.displayCondition;
    if (!dc?.enabled) return null;

    const prevFields = fields
      .slice(0, fieldIndex)
      .filter((f) => f.type !== "content" && f.type !== "aiChat");

    return (
      <div
        style={{
          marginTop: "8px",
          padding: "8px",
          background: "var(--background-color-2)",
          borderRadius: "6px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            marginBottom: "6px",
          }}
        >
          <span style={{ fontSize: "12px", color: "var(--text-color-2)" }}>
            {t("builder.cond.logic")}
          </span>
          <select
            className={style.selectInput}
            style={{ fontSize: "12px", padding: "3px 6px", width: "70px" }}
            value={dc.logic}
            onChange={(e) =>
              updateDisplayCondition(fieldIndex, {
                ...dc,
                logic: e.target.value as "and" | "or",
              })
            }
          >
            <option value="and">AND</option>
            <option value="or">OR</option>
          </select>
        </div>
        {dc.conditions.map((cond, ci) => (
          <div
            key={ci}
            style={{
              display: "flex",
              gap: "4px",
              alignItems: "center",
              marginBottom: "4px",
            }}
          >
            <select
              className={style.selectInput}
              style={{ fontSize: "12px", padding: "3px 6px", flex: 1 }}
              value={cond.fieldId}
              onChange={(e) => {
                const newConds = [...dc.conditions];
                newConds[ci] = { ...cond, fieldId: e.target.value, value: "" };
                updateDisplayCondition(fieldIndex, {
                  ...dc,
                  conditions: newConds,
                });
              }}
            >
              <option value="">{t("builder.cond.pickField")}</option>
              <optgroup label={t("builder.cond.systemVars")}>
                {SYSTEM_VARIABLES.map((sv) => (
                  <option key={sv.id} value={sv.id}>
                    {t(`builder.systemVar.${sv.key}`)}
                  </option>
                ))}
              </optgroup>
              {prevFields.length > 0 && (
                <optgroup label={t("builder.cond.formFields")}>
                  {prevFields.map((pf) => (
                    <option key={pf._id} value={pf._id}>
                      {pf.label || t("builder.unnamed.field")}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <select
              className={style.selectInput}
              style={{ fontSize: "12px", padding: "3px 6px", width: "80px" }}
              value={cond.operator}
              onChange={(e) => {
                const newConds = [...dc.conditions];
                newConds[ci] = {
                  ...cond,
                  operator: e.target.value as TDisplayConditionOperator,
                };
                updateDisplayCondition(fieldIndex, {
                  ...dc,
                  conditions: newConds,
                });
              }}
            >
              {CONDITION_OPERATORS.map((k) => (
                <option key={k} value={k}>
                  {t(`builder.operator.${k}`)}
                </option>
              ))}
            </select>
            {renderConditionValueInput(cond, (value) => {
              const newConds = [...dc.conditions];
              newConds[ci] = { ...cond, value };
              updateDisplayCondition(fieldIndex, {
                ...dc,
                conditions: newConds,
              });
            })}
            <button
              className={style.removeBtn}
              onClick={() => {
                const newConds = dc.conditions.filter((_, j) => j !== ci);
                if (newConds.length === 0) {
                  updateDisplayCondition(fieldIndex, {
                    ...dc,
                    enabled: false,
                    conditions: [],
                  });
                } else {
                  updateDisplayCondition(fieldIndex, {
                    ...dc,
                    conditions: newConds,
                  });
                }
              }}
            >
              ×
            </button>
          </div>
        ))}
        <button
          className={style.addFieldBtn}
          style={{ padding: "4px 8px", fontSize: "12px" }}
          onClick={() => addCondition(fieldIndex)}
        >
          {t("builder.cond.add")}
        </button>
      </div>
    );
  };

  const renderQuizSettings = (fieldIndex: number) => {
    if (!settings.quizMode) return null;
    const field = fields[fieldIndex];
    if (field.type === "content" || field.type === "aiChat") return null;
    if (field.permission !== "respondent") return null;

    const gradable = isGradable(field.type);

    return (
      <div className={style.fieldSubPanel}>
        <div className={style.fieldSubPanelTitle}>{t("builder.quiz.title")}</div>
        <div className={style.fieldSubPanelRow}>
          <span className={style.fieldSubPanelRowLabel}>{t("builder.quiz.points")}</span>
          <div className={style.fieldSubPanelInline}>
            <input
              className={style.fieldSubPanelInput}
              type="number"
              min={0}
              value={field.points || 0}
              onChange={(e) =>
                updateField(fieldIndex, { points: Number(e.target.value) })
              }
            />
            <span className={style.fieldSubPanelHint}>{t("builder.quiz.pointsUnit")}</span>
          </div>
        </div>
        {gradable ? (
          <div className={style.fieldSubPanelRow}>
            <span className={style.fieldSubPanelRowLabel}>{t("builder.quiz.answer")}</span>
            {field.type === "select" || field.type === "radio" ? (
              <select
                className={style.fieldSubPanelSelect}
                value={field.correctAnswer ?? ""}
                onChange={(e) => updateField(fieldIndex, { correctAnswer: e.target.value || undefined })}
              >
                <option value="">{t("builder.cond.pick")}</option>
                {field.options?.map((opt, i) => (
                  <option key={i} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : field.type === "number" ? (
              <input
                className={style.fieldSubPanelInput}
                type="number"
                value={field.correctAnswer ?? ""}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    correctAnswer: e.target.value
                      ? Number(e.target.value)
                      : undefined,
                  })
                }
              />
            ) : field.type === "checkbox" ? (
              <select className={style.fieldSubPanelSelect} value={field.correctAnswer === true ? "true" : field.correctAnswer === false ? "false" : ""} onChange={(e) => updateField(fieldIndex, { correctAnswer: e.target.value ? e.target.value === "true" : undefined })}>
                <option value="">{t("builder.cond.pick")}</option>
                <option value="true">{t("builder.quiz.checked")}</option><option value="false">{t("builder.quiz.unchecked")}</option>
              </select>
            ) : (
              <span className={style.fieldSubPanelHint}>
                {(field.options || []).map((opt) => (
                  <label key={opt}><input type="checkbox" checked={Array.isArray(field.correctAnswer) && field.correctAnswer.includes(opt)} onChange={() => updateField(fieldIndex, { correctAnswer: toggleCorrectOption(field.correctAnswer, opt) })} />{opt}</label>
                ))}
              </span>
            )}
          </div>
        ) : (
          <div className={style.fieldSubPanelHint}>
            {t("builder.quiz.manualHint")}
          </div>
        )}
      </div>
    );
  };

  const renderAssessmentFieldSettings = (fieldIndex: number) => {
    if (!settings.assessmentMode) return null;
    const field = fields[fieldIndex];
    if (field.type === "content") return null;
    if (field.permission !== "respondent") return null;

    const method: TGradingMethod = field.gradingMethod || "none";
    const selectedRubricIds = field.rubricIds?.length
      ? field.rubricIds
      : field.rubricId
        ? [field.rubricId]
        : [];

    return (
      <div className={style.fieldSubPanel}>
        <div className={style.fieldSubPanelTitle}>{t("builder.assess.title")}</div>
        <div className={style.fieldSubPanelRow}>
          <span className={style.fieldSubPanelRowLabel}>{t("builder.assess.method")}</span>
          <select
            className={style.fieldSubPanelSelect}
            value={method}
            onChange={(e) => {
              const next = e.target.value as TGradingMethod;
              updateField(fieldIndex, {
                gradingMethod: next === "none" ? undefined : next,
                rubricId: next === "rubric" ? field.rubricId : undefined,
                rubricIds: next === "rubric" ? field.rubricIds : undefined,
              });
            }}
          >
            <option value="none">{t("builder.assess.none")}</option>
            <option value="completion">{t("builder.assess.completion")}</option>
            <option value="manual_score">{t("builder.assess.manual")}</option>
            <option value="rubric">{t("builder.assess.rubric")}</option>
          </select>
        </div>
        {(method === "completion" || method === "manual_score") && (
          <div className={style.fieldSubPanelRow}>
            <span className={style.fieldSubPanelRowLabel}>{t("builder.quiz.points")}</span>
            <div className={style.fieldSubPanelInline}>
              <input
                className={style.fieldSubPanelInput}
                type="number"
                min={0}
                value={field.points || 0}
                onChange={(e) =>
                  updateField(fieldIndex, { points: Number(e.target.value) })
                }
              />
              <span className={style.fieldSubPanelHint}>{t("builder.quiz.pointsUnit")}</span>
            </div>
          </div>
        )}
        {method === "rubric" && (
          <div
            className={`${style.fieldSubPanelRow} ${style.fieldSubPanelRowTop}`}
          >
            <span className={style.fieldSubPanelRowLabel}>{t("builder.assess.rubric")}</span>
            <div>
              {rubrics.length === 0 ? (
                <div className={style.fieldSubPanelHint}>
                  {t("builder.assess.needRubric")}
                </div>
              ) : (
                <>
                  <div className={style.fieldSubPanelHint}>
                    {t("builder.assess.multiHint")}
                  </div>
                  <div className={style.rubricCheckList}>
                    {rubrics.map((r) => {
                      const selected = selectedRubricIds.includes(r.id);
                      return (
                        <label
                          key={r.id}
                          className={`${style.rubricCheckItem}${
                            selected ? ` ${style.rubricCheckItemSelected}` : ""
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...selectedRubricIds, r.id]
                                : selectedRubricIds.filter((id) => id !== r.id);
                              updateField(fieldIndex, {
                                rubricIds: next,
                                rubricId: next[0] || undefined,
                              });
                            }}
                          />
                          <span>{r.title}</span>
                          <span className={style.rubricCheckMeta}>
                            {t("builder.rubric.levels", { n: r.levels?.length || 0 })}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
        {method === "completion" && (
          <div className={style.fieldSubPanelHint}>
            {t("builder.assess.completionHint")}
          </div>
        )}
      </div>
    );
  };

  const uploadContentAttachment = async (fieldIndex: number, file: File) => {
    if (file.size > 20 * 1024 * 1024) {
      alert(t("builder.alert.fileTooLarge", { name: file.name }));
      return;
    }
    const field = fields[fieldIndex];
    setUploadingContentField(field._id);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const result = await FileAPI.CUploadFileForm({ data: fd });
      updateField(fieldIndex, {
        attachments: [
          ...(field.attachments || []),
          {
            originalName: result.originalName,
            key: result.key,
            mimeType: result.mimeType,
            size: result.size,
          },
        ],
      });
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setUploadingContentField(null);
    }
  };

  const renderDocResources = (fieldIndex: number) => {
    const field = fields[fieldIndex];
    return (
      <FieldDocResources
        editable
        attachments={field.attachments}
        links={field.links}
        uploading={uploadingContentField === field._id}
        onPreview={setPreviewFile}
        onUpload={(file) => uploadContentAttachment(fieldIndex, file)}
        onRemoveAttachment={(key) =>
          updateField(fieldIndex, {
            attachments: (field.attachments || []).filter((x) => x.key !== key),
          })
        }
        onAddLink={(link) =>
          updateField(fieldIndex, {
            links: [...(field.links || []), link],
          })
        }
        onPatchLink={(url, patch) =>
          updateField(fieldIndex, {
            links: (field.links || []).map((l) =>
              sanitizeHttpUrl(l.url) === url ? { ...l, ...patch } : l
            ),
          })
        }
        onRemoveLink={(i) =>
          updateField(fieldIndex, {
            links: (field.links || []).filter((_, idx) => idx !== i),
          })
        }
      />
    );
  };

  const renderFieldTypeSettings = (fieldIndex: number) => {
    const field = fields[fieldIndex];
    switch (field.type) {
      case "content":
        return (
          <div style={{ marginTop: "8px" }}>
            <div
              style={{
                fontSize: "12px",
                color: "var(--text-color-2)",
                marginBottom: "8px",
              }}
            >
              {t("builder.doc.contentHint")}
            </div>
            <MarkdownEditor
              value={field.content ?? ""}
              onChange={(md) => updateField(fieldIndex, { content: md })}
              placeholder={t("builder.doc.contentPlaceholder")}
              minHeight="220px"
              onImageUpload={handleEditorImageUpload}
            />
            {renderDocResources(fieldIndex)}
          </div>
        );
      case "aiChat":
        return (
          <div style={{ marginTop: "8px" }}>
            <div
              style={{
                fontSize: "12px",
                color: "var(--text-color-2)",
                marginBottom: "8px",
              }}
            >
              {t("builder.doc.aiHint")}
            </div>
            <MarkdownEditor
              value={field.content ?? ""}
              onChange={(md) => updateField(fieldIndex, { content: md })}
              placeholder={t("builder.doc.aiPlaceholder")}
              minHeight="220px"
              onImageUpload={handleEditorImageUpload}
            />
            {renderDocResources(fieldIndex)}
          </div>
        );
      case "docResponse":
        return (
          <div style={{ marginTop: "8px" }}>
            <div
              style={{
                fontSize: "12px",
                color: "var(--text-color-2)",
                marginBottom: "8px",
              }}
            >
              <Trans t={t} i18nKey="builder.doc.responseHint" components={{ c: <code /> }} />
            </div>
            <MarkdownEditor
              value={field.content ?? ""}
              onChange={(md) => updateField(fieldIndex, { content: md })}
              placeholder={t("builder.doc.responsePlaceholder")}
              minHeight="220px"
              onImageUpload={handleEditorImageUpload}
            />
            {renderDocResources(fieldIndex)}
          </div>
        );
      case "rating":
        return (
          <div
            style={{
              display: "flex",
              gap: "8px",
              alignItems: "center",
              marginTop: "4px",
            }}
          >
            <span style={{ fontSize: "12px", color: "var(--text-color-2)" }}>
              {t("builder.rating.max")}
            </span>
            <input
              className={style.fieldInput}
              type="number"
              min={1}
              max={10}
              style={{ width: "60px", fontSize: "12px", padding: "3px 6px" }}
              value={field.validation?.maxStars || 5}
              onChange={(e) =>
                updateField(fieldIndex, {
                  validation: {
                    ...field.validation,
                    maxStars: Number(e.target.value),
                  },
                })
              }
            />
          </div>
        );
      case "scale":
        return (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "4px",
              marginTop: "4px",
            }}
          >
            <div
              style={{ display: "flex", gap: "8px", alignItems: "center" }}
            >
              <span
                style={{ fontSize: "12px", color: "var(--text-color-2)" }}
              >
                {t("builder.scale.min")}
              </span>
              <input
                className={style.fieldInput}
                type="number"
                style={{ width: "50px", fontSize: "12px", padding: "3px 6px" }}
                value={field.validation?.min ?? 1}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    validation: {
                      ...field.validation,
                      min: Number(e.target.value),
                    },
                  })
                }
              />
              <span
                style={{ fontSize: "12px", color: "var(--text-color-2)" }}
              >
                {t("builder.scale.max")}
              </span>
              <input
                className={style.fieldInput}
                type="number"
                style={{ width: "50px", fontSize: "12px", padding: "3px 6px" }}
                value={field.validation?.max ?? 5}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    validation: {
                      ...field.validation,
                      max: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
            <div
              style={{ display: "flex", gap: "8px", alignItems: "center" }}
            >
              <input
                className={style.fieldInput}
                style={{ fontSize: "12px", padding: "3px 6px", flex: 1 }}
                placeholder={t("builder.scale.minLabel")}
                value={field.validation?.minLabel ?? ""}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    validation: {
                      ...field.validation,
                      minLabel: e.target.value,
                    },
                  })
                }
              />
              <input
                className={style.fieldInput}
                style={{ fontSize: "12px", padding: "3px 6px", flex: 1 }}
                placeholder={t("builder.scale.maxLabel")}
                value={field.validation?.maxLabel ?? ""}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    validation: {
                      ...field.validation,
                      maxLabel: e.target.value,
                    },
                  })
                }
              />
            </div>
          </div>
        );
      case "date":
      case "multiDate":
        return (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              marginTop: "4px",
            }}
          >
            <div
              style={{ display: "flex", gap: "8px", alignItems: "center" }}
            >
              <span
                style={{
                  fontSize: "12px",
                  color: "var(--text-color-2)",
                  minWidth: "50px",
                }}
              >
                {t("builder.date.start")}
              </span>
              <input
                className={style.fieldInput}
                type="date"
                style={{ fontSize: "12px", padding: "3px 6px", flex: 1 }}
                value={field.validation?.minDate ?? ""}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    validation: {
                      ...field.validation,
                      minDate: e.target.value,
                    },
                  })
                }
              />
              <span
                style={{
                  fontSize: "12px",
                  color: "var(--text-color-2)",
                  minWidth: "50px",
                }}
              >
                {t("builder.date.end")}
              </span>
              <input
                className={style.fieldInput}
                type="date"
                style={{ fontSize: "12px", padding: "3px 6px", flex: 1 }}
                value={field.validation?.maxDate ?? ""}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    validation: {
                      ...field.validation,
                      maxDate: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div
              style={{ display: "flex", gap: "6px", alignItems: "center" }}
            >
              <span
                style={{
                  fontSize: "12px",
                  color: "var(--text-color-2)",
                  minWidth: "50px",
                }}
              >
                {t("builder.date.allowedDays")}
              </span>
              {WEEKDAY_LABELS_MON_FIRST.map(
                ({ day: dayNum }) => {
                  const allowed: number[] =
                    field.validation?.allowedDays ?? [0, 1, 2, 3, 4, 5, 6];
                  const checked = allowed.includes(dayNum);
                  return (
                    <label
                      key={dayNum}
                      style={{
                        fontSize: "12px",
                        display: "flex",
                        alignItems: "center",
                        gap: "2px",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...allowed, dayNum]
                            : allowed.filter((d) => d !== dayNum);
                          updateField(fieldIndex, {
                            validation: {
                              ...field.validation,
                              allowedDays: next,
                            },
                          });
                        }}
                      />
                      {weekdayLabel(dayNum)}
                    </label>
                  );
                }
              )}
            </div>
            <div
              style={{
                display: "flex",
                gap: "4px",
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <span
                style={{ fontSize: "12px", color: "var(--text-color-2)" }}
              >
                {t("builder.date.selectable")}
              </span>
              <input
                className={style.fieldInput}
                type="number"
                min={0}
                style={{
                  fontSize: "12px",
                  padding: "3px 6px",
                  width: "40px",
                  textAlign: "center",
                }}
                value={field.validation?.availableFromDays ?? 1}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    validation: {
                      ...field.validation,
                      availableFromDays: Number(e.target.value),
                    },
                  })
                }
              />
              <span
                style={{ fontSize: "11px", color: "var(--text-color-2)" }}
              >
                {t("builder.date.daysBefore")}
              </span>
              <input
                className={style.fieldInput}
                type="time"
                style={{
                  fontSize: "12px",
                  padding: "3px 6px",
                  width: "90px",
                }}
                value={field.validation?.availableFrom ?? ""}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    validation: {
                      ...field.validation,
                      availableFrom: e.target.value,
                    },
                  })
                }
              />
              <span
                style={{ fontSize: "11px", color: "var(--text-color-2)" }}
              >
                ~
              </span>
              <input
                className={style.fieldInput}
                type="number"
                min={0}
                style={{
                  fontSize: "12px",
                  padding: "3px 6px",
                  width: "40px",
                  textAlign: "center",
                }}
                value={field.validation?.availableUntilDays ?? 0}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    validation: {
                      ...field.validation,
                      availableUntilDays: Number(e.target.value),
                    },
                  })
                }
              />
              <span
                style={{ fontSize: "11px", color: "var(--text-color-2)" }}
              >
                {t("builder.date.daysAfter")}
              </span>
              <input
                className={style.fieldInput}
                type="time"
                style={{
                  fontSize: "12px",
                  padding: "3px 6px",
                  width: "90px",
                }}
                value={field.validation?.availableUntil ?? ""}
                onChange={(e) =>
                  updateField(fieldIndex, {
                    validation: {
                      ...field.validation,
                      availableUntil: e.target.value,
                    },
                  })
                }
              />
            </div>
            {field.validation?.availableFrom &&
              field.validation?.availableUntil &&
              (() => {
                const fromDays = field.validation?.availableFromDays ?? 1;
                const untilDays = field.validation?.availableUntilDays ?? 0;
                const fromLabel =
                  fromDays === 0
                    ? t("builder.date.sameDay")
                    : fromDays === 1
                    ? t("builder.date.dayBefore")
                    : t("builder.date.nDaysBefore", { n: fromDays });
                const untilLabel =
                  untilDays === 0 ? t("builder.date.sameDay") : t("builder.date.nDaysAfter", { n: untilDays });
                return (
                  <div
                    style={{
                      fontSize: "11px",
                      color: "var(--text-color-2)",
                      fontStyle: "italic",
                    }}
                  >
                    {t("builder.date.example", {
                      from: fromLabel,
                      fromTime: field.validation.availableFrom,
                      until: untilLabel,
                      untilTime: field.validation.availableUntil,
                    })}
                  </div>
                );
              })()}
          </div>
        );
      case "counter":
        return (
          <div
            style={{
              display: "flex",
              gap: "8px",
              alignItems: "center",
              marginTop: "4px",
            }}
          >
            <span style={{ fontSize: "12px", color: "var(--text-color-2)" }}>
              {t("builder.counter.max")}
            </span>
            <input
              className={style.fieldInput}
              type="number"
              min={1}
              style={{ width: "60px", fontSize: "12px", padding: "3px 6px" }}
              value={field.validation?.maxCount || ""}
              onChange={(e) =>
                updateField(fieldIndex, {
                  validation: {
                    ...field.validation,
                    maxCount: Number(e.target.value),
                  },
                })
              }
            />
            <span style={{ fontSize: "12px", color: "var(--text-color-2)" }}>
              {t("builder.counter.unit")}
            </span>
          </div>
        );
      case "approval": {
        const steps = field.approvalLine?.steps?.length
          ? field.approvalLine.steps
          : [{ order: 0, label: t("builder.approval.stepDefault", { n: 1 }), mode: "pick" as const }];
        const candidates = approvalCandidates;

        const setSteps = (
          next: {
            order: number;
            label: string;
            mode: "fixed" | "pick";
            approver?: {
              user: string;
              userId: string;
              userName: string;
            };
          }[]
        ) => {
          updateField(fieldIndex, {
            approvalLine: {
              ...field.approvalLine,
              steps: next.map((s, i) => ({ ...s, order: i })),
            },
          });
        };

        return (
          <div
            style={{
              marginTop: "8px",
              padding: "10px",
              background: "var(--background-color-2)",
              borderRadius: "8px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "4px",
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-color-1)",
              }}
            >
              {t("builder.approval.line")}
              <SettingsHint text={t("builder.approval.lineHint")} />
            </div>
            {steps.map((step, si) => (
              <div
                key={si}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  padding: "8px",
                  background: "var(--background-color)",
                  borderRadius: "6px",
                  border: "1px solid var(--border-color)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    gap: "6px",
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    style={{
                      fontSize: "11px",
                      color: "var(--text-color-2)",
                      minWidth: "28px",
                    }}
                  >
                    {t("builder.approval.stepNo", { n: si + 1 })}
                  </span>
                  <input
                    className={style.fieldInput}
                    style={{ flex: 1, minWidth: "120px", fontSize: "12px" }}
                    value={step.label}
                    placeholder={t("builder.approval.stepName")}
                    onChange={(e) => {
                      const next = steps.map((s, i) =>
                        i === si ? { ...s, label: e.target.value } : s
                      );
                      setSteps(next);
                    }}
                  />
                  <select
                    className={style.selectInput}
                    style={{ fontSize: "12px", padding: "4px 8px" }}
                    value={step.mode}
                    onChange={(e) => {
                      const mode = e.target.value as "fixed" | "pick";
                      const next = steps.map((s, i) =>
                        i === si ? { ...s, mode } : s
                      );
                      setSteps(next);
                    }}
                  >
                    <option value="pick">{t("builder.approval.pick")}</option>
                    <option value="fixed">{t("builder.approval.fixed")}</option>
                  </select>
                  <button
                    type="button"
                    className={style.removeBtn}
                    title={t("builder.approval.removeStep")}
                    disabled={steps.length <= 1}
                    onClick={() =>
                      setSteps(steps.filter((_, i) => i !== si))
                    }
                  >
                    <MI icon="close" size={16} />
                  </button>
                </div>
                {step.approver?.userId ? (
                  <CirculationUserChips
                    users={[step.approver]}
                    onRemove={() => {
                      const next = steps.map((s, i) =>
                        i === si ? { ...s, approver: undefined } : s
                      );
                      setSteps(next);
                    }}
                  />
                ) : (
                  <ApprovalUserSearchInput
                    candidates={candidates}
                    placeholder={t("builder.approval.search")}
                    ariaLabel={
                      step.mode === "pick"
                        ? t("builder.approval.searchDefaultAria", {
                            step: step.label || t("builder.approval.stepNo", { n: si + 1 }),
                          })
                        : t("builder.approval.searchAria", {
                            step: step.label || t("builder.approval.stepNo", { n: si + 1 }),
                          })
                    }
                    onPick={(u) => {
                      const next = steps.map((s, i) =>
                        i === si
                          ? {
                              ...s,
                              approver: {
                                user: u.user,
                                userId: u.userId,
                                userName: u.userName,
                              },
                            }
                          : s
                      );
                      setSteps(next);
                    }}
                  />
                )}
              </div>
            ))}
            <button
              type="button"
              className={style.addOptionLink}
              onClick={() =>
                setSteps([
                  ...steps,
                  {
                    order: steps.length,
                    label: t("builder.approval.stepDefault", { n: steps.length + 1 }),
                    mode: "pick",
                  },
                ])
              }
            >
              {t("builder.approval.addStep")}
            </button>
          </div>
        );
      }
      case "circulation": {
        const circulation = getCirculationConfig(field);
        const circulationCandidates = circulationCandidatesForBoard(
          board,
          boardMembers
        );
        return (
          <div
            style={{
              marginTop: "8px",
              padding: "10px",
              background: "var(--background-color-2)",
              borderRadius: "8px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "4px",
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-color-1)",
              }}
            >
              {t("builder.circulation.title")}
              <SettingsHint text={t("builder.circulation.hint")} />
            </div>
            <select
              className={style.selectInput}
              style={{ fontSize: "12px", padding: "4px 8px" }}
              value={circulation.mode === "off" ? "pick" : circulation.mode}
              onChange={(e) => {
                const mode = e.target.value as TApprovalCirculationMode;
                updateField(fieldIndex, {
                  circulation: {
                    mode,
                    users: circulation.users,
                  },
                });
              }}
            >
              <option value="pick">{t("builder.approval.pick")}</option>
              <option value="fixed">{t("builder.approval.fixed")}</option>
            </select>
            {(circulation.mode === "fixed" || circulation.mode === "pick") && (
              <ApprovalCirculationPicker
                selected={circulation.users}
                candidates={circulationCandidates}
                onChange={(users) =>
                  updateField(fieldIndex, {
                    circulation: { mode: circulation.mode, users },
                  })
                }
              />
            )}
          </div>
        );
      }
      default:
        return null;
    }
  };

  const renderAdvancedSettings = (fieldIndex: number) => {
    const field = fields[fieldIndex];
    return (
      <div className={style.advancedPanel}>
        <div className={style.advancedOption}>
          <label className={style.advancedOptionLabel}>
            <input
              type="checkbox"
              checked={field.displayCondition?.enabled || false}
              onChange={(e) => {
                if (e.target.checked) {
                  addCondition(fieldIndex);
                } else {
                  updateDisplayCondition(fieldIndex, {
                    enabled: false,
                    logic: "and",
                    conditions: [],
                  });
                }
              }}
            />
            {t("builder.field.condToggle")}
          </label>
          {renderConditionEditor(fieldIndex)}
        </div>

        {field.type !== "content" && field.type !== "aiChat" && (
          <div className={style.advancedOption}>
            <label className={style.advancedOptionLabel}>
              <input
                type="checkbox"
                checked={field.duplicateCheck?.enabled || false}
                onChange={(e) => {
                  updateDuplicateCheck(fieldIndex, {
                    enabled: e.target.checked,
                    mode: field.duplicateCheck?.mode || "free",
                    allowedCount: field.duplicateCheck?.allowedCount || 1,
                  });
                }}
              />
              {t("builder.field.dupCheck")}
            </label>
            {field.duplicateCheck?.enabled && (
              <div className={style.fieldSubPanel}>
                <div className={style.fieldSubPanelInline}>
                  <select
                    className={style.fieldSubPanelSelect}
                    value={field.duplicateCheck.mode}
                    onChange={(e) =>
                      updateDuplicateCheck(fieldIndex, {
                        ...field.duplicateCheck!,
                        mode: e.target.value as "free" | "preRegistration",
                      })
                    }
                  >
                    <option value="free">{t("builder.field.free")}</option>
                    <option value="preRegistration">{t("builder.field.preReg")}</option>
                  </select>
                  <span className={style.fieldSubPanelHint}>{t("builder.field.allowedCount")}</span>
                  <input
                    className={style.fieldSubPanelInput}
                    type="number"
                    min={1}
                    value={field.duplicateCheck.allowedCount}
                    onChange={(e) =>
                      updateDuplicateCheck(fieldIndex, {
                        ...field.duplicateCheck!,
                        allowedCount: Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {renderQuizSettings(fieldIndex)}
        {renderAssessmentFieldSettings(fieldIndex)}
      </div>
    );
  };

  // ─── Render active field card ───

  const renderActiveField = (field: TAltFormField, index: number) => (
    <>
      {/* 드래그 핸들 — 드래그로 순서 변경, 클릭 시 접기 */}
      <div className={style.fieldDragHandle}>
        <span
          className={style.dragDots}
          draggable
          title={t("builder.field.dragCollapse")}
          onDragStart={(e) => handleFieldDragStart(e, index)}
          onDragEnd={handleFieldDragEnd}
          onClick={(e) => {
            e.stopPropagation();
            if (suppressCollapseClickRef.current) {
              suppressCollapseClickRef.current = false;
              return;
            }
            setActiveFieldId(null);
          }}
        >
          <MI icon="drag_indicator" size={20} />
        </span>
      </div>

      {/* Label + type selector */}
      <div className={style.fieldEditHeader}>
        <input
          className={style.gfLabelInput}
          placeholder={
            field.type === "content"
              ? t("builder.field.titleContent")
              : field.type === "docResponse"
                ? t("builder.field.titleDocResponse")
                : field.type === "aiChat"
                  ? t("builder.field.titleAiChat")
                  : t("builder.field.question")
          }
          value={field.label}
          onChange={(e) => updateField(index, { label: e.target.value })}
        />
        <select
          className={style.fieldTypeSelectGf}
          value={field.type}
          onChange={(e) => {
            const nextType = e.target.value as TAltFormFieldType;
            const usesContentTemplate =
              nextType === "content" ||
              nextType === "docResponse" ||
              nextType === "aiChat";
            updateField(index, {
              type: nextType,
              required: nextType === "content" ? false : field.required,
              content: usesContentTemplate
                ? field.content ?? ""
                : field.content,
              attachments: usesContentTemplate
                ? field.attachments || []
                : field.attachments,
              links: usesContentTemplate ? field.links || [] : field.links,
              options:
                needsOptions(nextType) &&
                (!field.options || field.options.length === 0)
                  ? defaultOptions()
                  : field.options,
              approvalLine:
                nextType === "approval"
                  ? field.approvalLine?.steps?.length
                    ? field.approvalLine
                    : defaultApprovalLine()
                  : field.approvalLine,
              circulation:
                nextType === "circulation"
                  ? field.circulation?.mode
                    ? field.circulation
                    : defaultCirculation()
                  : field.circulation,
            });
          }}
        >
          {FIELD_TYPE_GROUPS.map((group) => {
            const types = group.types.filter(
              (ft) => ft !== "aiChat" || canAddAiChat || field.type === "aiChat"
            );
            if (
              group.id === "choice" &&
              field.type === "checkbox" &&
              !types.includes("checkbox")
            ) {
              types.unshift("checkbox");
            }
            if (types.length === 0) return null;
            return (
              <optgroup key={group.id} label={t(`builder.typeGroup.${group.id}`)}>
                {types.map((ft) => (
                  <option key={ft} value={ft}>
                    {fieldTypeLabel(ft)}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
      </div>

      {/* Field content (options, type settings) */}
      <div className={style.fieldEditContent}>
        {/* Options */}
        {needsOptions(field.type) && (
          <div>
            {field.options?.map((opt, oi) => (
              <div key={oi} className={style.optionRowGf}>
                {renderOptionIcon(field.type)}
                <input
                  className={style.optionInputGf}
                  value={opt}
                  data-option-input={`${field._id}:${oi}`}
                  onChange={(e) => updateOption(index, oi, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    applyOptionListEdit(
                      index,
                      field._id,
                      applyOptionEnter(field.options, oi)
                    );
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text");
                    const applied = applyOptionPaste(field.options, oi, text);
                    if (!applied) return;
                    e.preventDefault();
                    applyOptionListEdit(index, field._id, applied);
                  }}
                  placeholder={t("builder.option", { n: oi + 1 })}
                />
                <button
                  className={style.removeBtn}
                  onClick={() => removeOption(index, oi)}
                  type="button"
                  title={t("builder.field.removeOption")}
                  aria-label={t("builder.field.removeOptionAria", { n: oi + 1 })}
                >
                  <MI icon="close" size={18} />
                </button>
              </div>
            ))}
            <div className={style.optionRowGf}>
              {renderOptionIcon(field.type)}
              <button
                className={style.addOptionLink}
                onClick={() => addOption(index)}
                type="button"
              >
                {t("builder.field.addOption")}
              </button>
            </div>
          </div>
        )}

        {/* Type-specific settings */}
        {renderFieldTypeSettings(index)}
      </div>

      {/* Advanced settings toggle */}
      <div className={style.advancedToggle}>
        <button
          type="button"
          className={style.advancedToggleBtn}
          onClick={() =>
            setExpandedField(
              expandedField === field._id ? null : field._id
            )
          }
        >
          {expandedField === field._id
            ? t("builder.field.advancedClose")
            : t("builder.field.advancedOpen")}
        </button>
        {expandedField === field._id && renderAdvancedSettings(index)}
      </div>

      {/* Action bar */}
      <div className={style.fieldActionBar}>
        <div className={style.fieldActionLeft}>
          {field.type !== "content" && (
            <>
              <label className={style.requiredToggle}>
                {t("builder.field.required")}
                <ToggleSwitch
                  checked={field.required}
                  onChange={(v) => updateField(index, { required: v })}
                />
              </label>
              <div className={style.actionDivider} />
              <select
                className={style.selectInput}
                style={{
                  minWidth: "100px",
                  padding: "4px 8px",
                  fontSize: "12px",
                }}
                value={field.permission}
                onChange={(e) =>
                  updateField(index, {
                    permission: e.target.value as "respondent" | "owner",
                  })
                }
              >
                <option value="respondent">{t("builder.field.byRespondent")}</option>
                <option value="owner">{t("builder.field.byOwner")}</option>
              </select>
              {field.permission === "owner" && (
                <label className={style.fieldCheckbox}>
                  <input
                    type="checkbox"
                    checked={field.visibleToRespondent}
                    onChange={(e) =>
                      updateField(index, {
                        visibleToRespondent: e.target.checked,
                      })
                    }
                  />
                  {t("builder.field.visibleToRespondent")}
                </label>
              )}
            </>
          )}
          {field.type === "content" && (
            <span style={{ fontSize: "12px", color: "var(--text-color-2)" }}>
              {t("builder.field.docNote")}
            </span>
          )}
        </div>
        <div className={style.fieldActionRight}>
          <button
            className={style.iconBtn}
            onClick={() => duplicateField(index)}
            title={t("builder.field.copy")}
          >
            <MI icon="content_copy" size={20} />
          </button>
          <button
            className={`${style.iconBtn} ${style.iconBtnDanger}`}
            onClick={() => removeField(index)}
            title={t("builder.action.delete")}
          >
            <MI icon="delete" size={20} />
          </button>
        </div>
      </div>
    </>
  );

  // ─── Floating toolbar (양식 탭에서 항상 표시) ───

  const renderFloatingToolbar = () => (
    <div className={style.fieldAddToolbar} data-field-toolbar>
      <button
        type="button"
        className={`${style.toolbarBtn} ${style.toolbarBtnPrimary}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("text")}
        title={t("builder.add.default")}
        aria-label={t("builder.add.aria")}
      >
        <MI icon="add" size={22} />
      </button>
      <div className={style.toolbarDivider} />
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("text")}
        title={t("fieldType.text")}
      >
        <MI icon="short_text" size={22} />
      </button>
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("textarea")}
        title={t("fieldType.textarea")}
      >
        <MI icon="notes" size={22} />
      </button>
      <div className={style.toolbarDivider} />
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("radio")}
        title={t("fieldType.radio")}
      >
        <MI icon="radio_button_checked" size={22} />
      </button>
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("multiSelect")}
        title={t("fieldType.multiSelect")}
      >
        <MI icon="check_box" size={22} />
      </button>
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("select")}
        title={t("fieldType.select")}
      >
        <MI icon="arrow_drop_down_circle" size={22} />
      </button>
      <div className={style.toolbarDivider} />
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("content")}
        title={t("fieldType.content")}
      >
        <MI icon="article" size={22} />
      </button>
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("docResponse")}
        title={t("fieldType.docResponse")}
      >
        <MI icon="edit_note" size={22} />
      </button>
      {canAddAiChat && (
        <button
          type="button"
          className={style.toolbarBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => addFieldOfType("aiChat")}
          title={t("fieldType.aiChat")}
        >
          <MI icon="smart_toy" size={22} />
        </button>
      )}
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={addCanvasField}
        title={t("builder.canvas")}
        aria-label={t("builder.canvas")}
      >
        <MI icon="code_blocks" size={22} />
      </button>
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("date")}
        title={t("fieldType.date")}
      >
        <MI icon="calendar_today" size={22} />
      </button>
      <div className={style.toolbarDivider} />
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("signature")}
        title={t("fieldType.signature")}
        aria-label={t("fieldType.signature")}
      >
        <MI icon="signature" size={22} />
      </button>
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("drawing")}
        title={t("fieldType.drawing")}
        aria-label={t("fieldType.drawing")}
      >
        <MI icon="draw" size={22} />
      </button>
      <button
        type="button"
        className={style.toolbarBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => addFieldOfType("location")}
        title={t("builder.add.location")}
        aria-label={t("builder.add.location")}
      >
        <MI icon="location_on" size={22} />
      </button>
    </div>
  );

  // ─── Main render ───

  // 링크·응답하기·제출현황 같은 바로가기 단추
  const shortcutActions = (
    <>
      {currentFormId && !isDraft && onCopyFormLink && !settings.directInputMode && (
        <button
          type="button"
          className={style.formCardIconBtn}
          title={t("builder.action.copyLink")}
          onClick={() => onCopyFormLink(currentFormId)}
        >
          <Svg type="link" width="20px" height="20px" />
        </button>
      )}
      {currentFormId && onRespondForm && !isDraft && !settings.directInputMode && ( // 직접 입력은 응답을 받지 않는다(#2635)
        <button
          type="button"
          className={style.formCardIconBtn}
          title={t("builder.action.respond")}
          onClick={() => (!isDirty || window.confirm(LEAVE_MESSAGE)) && onRespondForm(currentFormId)} // ?mode=만 바뀌어 길잡이가 못 봄(#2605)
        >
          <Svg type="edit" width="20px" height="20px" />
        </button>
      )}
      {currentFormId && !isDraft && (
        <button
          type="button"
          className={style.formCardIconBtn}
          title={t("builder.action.tracker")}
          onClick={() => setShowTracker(true)}
        >
          <Svg type="list_check" width="20px" height="20px" />
        </button>
      )}
    </>
  );

  // 저장·공개·삭제 (새 디자인: 문서 작성처럼 화면 아래 고정 줄에 둔다)
  const saveActions = (
    <>
      <button
        type="button"
        className={`${style.formCardIconBtn} ${style.builderTextAction} ${
          isDirty ? style.formCardIconBtnDirty : ""
        }`}
        title={isSaving ? t("builder.action.saving") : t("builder.action.save")}
        onClick={() => handleSave("keep")}
        disabled={isSaving || isDeleting || (!isDirty && !!currentFormId)}
      >
        <Svg type="save" width="20px" height="20px" />
        <span className={style.builderActionLabel}>{t("builder.action.save")}</span>
      </button>
      {isDraft ? (
        <button
          type="button"
          className={`${style.formCardIconBtn} ${style.builderTextAction}`}
          title={isSaving ? t("builder.action.publishing") : t("builder.action.publish")}
          onClick={() => handleSave("public")}
          disabled={isSaving || isDeleting || !title.trim()}
          style={{ color: "var(--status-success)" }}
        >
          <Svg type="unarchive" width="20px" height="20px" />
          <span className={style.builderActionLabel}>{t("builder.action.publish")}</span>
        </button>
      ) : (
        <button
          type="button"
          className={`${style.formCardIconBtn} ${style.builderTextAction}`}
          title={isSaving ? t("builder.action.unpublishing") : t("builder.action.unpublish")}
          onClick={() => handleSave("private")}
          disabled={isSaving || isDeleting || !title.trim()}
        >
          <Svg type="archive" width="20px" height="20px" />
          <span className={style.builderActionLabel}>{t("builder.action.unpublish")}</span>
        </button>
      )}
      {currentFormId && isDraft && (
        <button
          type="button"
          className={`${style.formCardIconBtn} ${style.builderTextAction} ${style.formCardIconBtnDanger}`}
          title={t("builder.action.delete")}
          onClick={requestDelete}
          disabled={isSaving || isDeleting}
        >
          <Svg type="trash" width="20px" height="20px" />
          <span className={style.builderActionLabel}>{t("builder.action.delete")}</span>
        </button>
      )}
    </>
  );

  // 기본 스타일: 머리 줄에 모두 둔다
  const headerActions = (
    <>
      {shortcutActions}
      {saveActions}
    </>
  );

  const renderStatusBadge = (extraStyle?: CSSProperties) => (
    <span
      className={`${style.formCardBadge} ${
        isDraft ? style.badgePending : style.badgeOpen
      }`}
      style={extraStyle}
    >
      {isDraft ? t("builder.status.draft") : t("builder.status.published")}
    </span>
  );

  // 새 디자인: 왼쪽 목차 — 누르면 그 항목·설정 칸으로 이동
  const renderOutline = () => (
    <nav className={style.builderOutline} aria-label={t("builder.outline.aria")}>
      {/* 제목을 누르면 양식·설정 화면 맨 위로 — 질문이 없어도 돌아갈 수 있게 */}
      <button
        type="button"
        className={`${style.builderOutlineHeading} ${
          style.builderOutlineHeadingBtn
        } ${builderTab === "form" ? style.builderOutlineHeadingActive : ""}`}
        aria-pressed={builderTab === "form"}
        onClick={() => {
          setBuilderTab("form");
          setOutlineTarget(null);
          builderBodyRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }}
      >
        {t("builder.outline.form", { n: fields.length })}
      </button>
      {fields.map((field, index) => (
        <button
          type="button"
          key={field._id}
          className={`${style.builderOutlineItem} ${
            builderTab === "form" && outlineSpyId === field._id
              ? style.builderOutlineItemActive
              : ""
          }`}
          onClick={() => {
            setBuilderTab("form");
            setActiveFieldId(field._id);
            setOutlineTarget({ kind: "field", key: field._id });
            spyOutlineTo(field._id);
          }}
        >
          <span className={style.fieldNumber}>{index + 1}</span>
          <span className={style.builderOutlineLabel}>
            {fieldDisplayLabel(field)}
          </span>
          {field.required && (
            <span className={style.builderOutlineRequired} title={t("builder.field.required")} />
          )}
          <span className={style.builderOutlineType}>
            {fieldTypeLabel(field.type)}
          </span>
        </button>
      ))}
      <button
        type="button"
        className={`${style.builderOutlineHeading} ${
          style.builderOutlineHeadingBtn
        } ${style.builderOutlineDivider} ${
          builderTab === "settings" ? style.builderOutlineHeadingActive : ""
        }`}
        aria-pressed={builderTab === "settings"}
        onClick={() => {
          setBuilderTab("settings");
          setOutlineTarget(null);
          builderBodyRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }}
      >
        {t("builder.tab.settings")}
      </button>
      {SETTINGS_SECTIONS.map((name) => (
        <button
          type="button"
          key={name}
          className={`${style.builderOutlineItem} ${
            builderTab === "settings" && outlineSpyId === name
              ? style.builderOutlineItemActive
              : ""
          }`}
          onClick={() => {
            setBuilderTab("settings");
            setOutlineTarget({ kind: "settings", key: name });
            spyOutlineTo(name);
          }}
        >
          <span className={style.builderOutlineLabel}>{t(`builder.section.${name}`)}</span>
        </button>
      ))}
    </nav>
  );

  return (
    <div className={style.builderContainer}>
      {/* Header — 새 디자인은 제목 카드 안으로 옮김 */}
      {!isModernStyle && (
        <div className={style.builderHeader}>
          <div className={style.builderHeaderLeft}>
            <button className={style.backBtn} onClick={leaveBuilder}>
              <Svg type="chevronLeft" width="20px" height="20px" />
            </button>
            <span className={style.rendererHeaderTitle}>
              {title.trim() || t("builder.header.untitled")}
            </span>
            {renderStatusBadge({ marginLeft: 8 })}
          </div>
          <div className={style.builderHeaderActions}>{headerActions}</div>
        </div>
      )}

      <div className={style.builderBody} ref={builderBodyRef}>
        {isModernStyle && renderOutline()}

        {/* Title Card — 새 디자인: 뒤로·상태·작업 단추를 카드 안에 */}
        <div className={`${style.gfCard} ${style.titleCard}`}>
          {isModernStyle && (
            <div className={style.subPageBackRow}>
              <button type="button" className={`${style.backBtn} ${style.rendererCardBack}`} onClick={leaveBuilder}
                title={t("builder.header.back")}
                aria-label={t("builder.header.back")}
              >
                <Svg type="chevronLeft" width="18px" height="18px" />
                {t("builder.header.backLabel")}
              </button>
            </div>
          )}
          <div className={style.titleCardBody}>
            <span className={style.titleCardEyebrow}>
              {isModernStyle ? renderStatusBadge() : t("builder.header.info")}
            </span>
            <input
              className={style.gfTitleInput}
              placeholder={t("builder.header.titlePlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label={t("builder.header.titlePlaceholder")}
            />
            <input
              className={style.gfDescInput}
              placeholder={t("builder.header.descPlaceholder")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-label={t("builder.header.descAria")}
            />
          </div>
          {isModernStyle && (
            <div className={style.titleCardActions}>{shortcutActions}</div>
          )}
        </div>

        {/* 양식 / 설정 탭 — 보드 Tab과 동일한 밑줄형 */}
        <div className={style.builderTabBar}>
          <button
            type="button"
            className={`${style.builderTabItem} ${
              builderTab === "form" ? style.builderTabItemActive : ""
            }`}
            onClick={() => setBuilderTab("form")}
          >
            {t("builder.tab.form")}
          </button>
          <button
            type="button"
            className={`${style.builderTabItem} ${
              builderTab === "settings" ? style.builderTabItemActive : ""
            }`}
            onClick={() => setBuilderTab("settings")}
          >
            {t("builder.tab.settings")}
          </button>
        </div>

        {builderTab === "settings" && (
          <div className={style.settingsCard}>
            <div className={style.settingsSections}>
              <section
                className={style.settingsSection}
                data-settings-section="period"
              >
                <h4 className={style.settingsSectionTitle}>{t("builder.section.period")}</h4>
                <div className={style.settingsSectionBody}>
                  <div className={style.settingsDateGrid}>
                    <div className={style.settingsItem}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.startAt")}</span>
                        <SettingsHint text={t("builder.settings.startHint")} />
                      </div>
                      <input
                        type="datetime-local"
                        className={style.settingsDateInput}
                        value={settings.openAt}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, openAt: e.target.value }))
                        }
                        onClick={(e) => {
                          const el = e.currentTarget;
                          try {
                            el.showPicker?.();
                          } catch {
                            /* 일부 환경에서 showPicker 미지원/거부 */
                          }
                        }}
                      />
                    </div>
                    <div className={style.settingsItem}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.dueAt")}</span>
                        <SettingsHint text={t("builder.settings.dueHint")} />
                      </div>
                      <input
                        type="datetime-local"
                        className={style.settingsDateInput}
                        value={settings.closeAt}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            closeAt: e.target.value,
                          }))
                        }
                        onClick={(e) => {
                          const el = e.currentTarget;
                          try {
                            el.showPicker?.();
                          } catch {
                            /* 일부 환경에서 showPicker 미지원/거부 */
                          }
                        }}
                      />
                    </div>
                  </div>
                  <div className={style.settingsItemRow}>
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.weekday")}</span>
                        <SettingsHint text={t("builder.settings.weekdayHint")} />
                      </div>
                      {!canEnableWeekdaySchedule(settings) && (
                        <p className={style.settingsInlineNote}>
                          {t("builder.settings.weekdayNeeds")}
                        </p>
                      )}
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={settings.weekdaySchedule.enabled}
                        disabled={!canEnableWeekdaySchedule(settings)}
                        onChange={(v) =>
                          setSettings((s) => ({
                            ...s,
                            weekdaySchedule: {
                              ...s.weekdaySchedule,
                              enabled: v,
                            },
                          }))
                        }
                      />
                      <span className={style.settingsToggleText}>
                        {settings.weekdaySchedule.enabled ? t("builder.settings.on") : t("builder.settings.off")}
                      </span>
                    </div>
                  </div>
                  {settings.weekdaySchedule.enabled &&
                    canEnableWeekdaySchedule(settings) && (
                      <div className={style.weekdaySchedulePanel}>
                        <div className={style.settingsItem}>
                          <div className={style.settingsLabelRow}>
                            <span className={style.settingsLabel}>{t("builder.settings.weekdayDays")}</span>
                          </div>
                          <div className={style.weekdayChipRow}>
                            {WEEKDAY_LABELS_MON_FIRST.map(({ day }) => {
                              const selected =
                                settings.weekdaySchedule.daysOfWeek.includes(
                                  day
                                );
                              return (
                                <button
                                  key={day}
                                  type="button"
                                  className={`${style.weekdayChip} ${
                                    selected ? style.weekdayChipSelected : ""
                                  }`}
                                  aria-pressed={selected}
                                  onClick={() =>
                                    setSettings((s) => {
                                      const set = new Set(
                                        s.weekdaySchedule.daysOfWeek
                                      );
                                      if (set.has(day)) set.delete(day);
                                      else set.add(day);
                                      return {
                                        ...s,
                                        weekdaySchedule: {
                                          ...s.weekdaySchedule,
                                          daysOfWeek: Array.from(set).sort(
                                            (a, b) => a - b
                                          ),
                                        },
                                      };
                                    })
                                  }
                                >
                                  {weekdayLabel(day)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div className={style.settingsDateGrid}>
                          <div className={style.settingsItem}>
                            <div className={style.settingsLabelRow}>
                              <span className={style.settingsLabel}>
                                {t("builder.settings.startTime")}
                              </span>
                            </div>
                            <input
                              type="time"
                              className={style.settingsDateInput}
                              value={settings.weekdaySchedule.startTime}
                              onChange={(e) =>
                                setSettings((s) => ({
                                  ...s,
                                  weekdaySchedule: {
                                    ...s.weekdaySchedule,
                                    startTime: e.target.value,
                                  },
                                }))
                              }
                            />
                          </div>
                          <div className={style.settingsItem}>
                            <div className={style.settingsLabelRow}>
                              <span className={style.settingsLabel}>{t("builder.settings.end")}</span>
                            </div>
                            <div className={style.weekdayEndRow}>
                              <label className={style.weekdayOffsetField}>
                                <span className={style.weekdayOffsetPrefix}>+</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={MAX_END_DAY_OFFSET}
                                  className={style.weekdayOffsetInput}
                                  value={
                                    settings.weekdaySchedule.endDayOffset ?? 0
                                  }
                                  aria-label={t("builder.settings.endDaysAria")}
                                  onChange={(e) => {
                                    const n = Number(e.target.value);
                                    setSettings((s) => ({
                                      ...s,
                                      weekdaySchedule: {
                                        ...s.weekdaySchedule,
                                        endDayOffset: Number.isInteger(n)
                                          ? Math.max(
                                              0,
                                              Math.min(MAX_END_DAY_OFFSET, n)
                                            )
                                          : 0,
                                      },
                                    }));
                                  }}
                                />
                                <span>{t("builder.settings.dayUnit")}</span>
                              </label>
                              <input
                                type="time"
                                className={style.settingsDateInput}
                                value={settings.weekdaySchedule.endTime}
                                onChange={(e) =>
                                  setSettings((s) => ({
                                    ...s,
                                    weekdaySchedule: {
                                      ...s.weekdaySchedule,
                                      endTime: e.target.value,
                                    },
                                  }))
                                }
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                </div>
              </section>

              <section
                className={style.settingsSection}
                data-settings-section="submission"
              >
                <h4 className={style.settingsSectionTitle}>{t("builder.section.submission")}</h4>
                <div className={style.settingsSectionBody}>
                  <div className={style.settingsItemRow}>
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.multi")}</span>
                        <SettingsHint text={t("builder.settings.multiHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={settings.allowMultipleResponses}
                        onChange={(v) =>
                          setSettings((s) => ({
                            ...s,
                            allowMultipleResponses: v,
                          }))
                        }
                      />
                      <span className={style.settingsToggleText}>
                        {settings.allowMultipleResponses ? t("builder.settings.allow") : t("builder.settings.disallow")}
                      </span>
                    </div>
                  </div>
                  <div className={style.settingsItemRow}>
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.edit")}</span>
                        <SettingsHint text={t("builder.settings.editHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={settings.allowResubmit}
                        onChange={(v) =>
                          setSettings((s) => ({ ...s, allowResubmit: v }))
                        }
                      />
                      <span className={style.settingsToggleText}>
                        {settings.allowResubmit ? t("builder.settings.allow") : t("builder.settings.disallow")}
                      </span>
                    </div>
                  </div>
                  <div className={style.settingsItemRow}>
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.required")}</span>
                        <SettingsHint text={t("builder.settings.requiredHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={settings.requiredMode}
                        onChange={(v) =>
                          setSettings((s) => ({ ...s, requiredMode: v }))
                        }
                      />
                      <span className={style.settingsToggleText}>
                        {settings.requiredMode ? t("builder.field.required") : t("builder.settings.requiredOff")}
                      </span>
                    </div>
                  </div>
                  {settings.requiredMode &&
                    settings.allowMultipleResponses && (
                      <div className={style.settingsNested}>
                        <div className={style.settingsNestedRow}>
                          <div className={style.settingsNestedText}>
                            <div className={style.settingsLabelRow}>
                              <span className={style.settingsNestedLabel}>
                                {t("builder.settings.target")}
                              </span>
                              <SettingsHint text={t("builder.settings.targetHint")} />
                            </div>
                          </div>
                          <div className={style.settingsNestedControl}>
                            <input
                              type="number"
                              className={style.settingsNestedInput}
                              min={1}
                              step={1}
                              value={settings.requiredResponseCount}
                              disabled={
                                settings.weekdaySchedule.enabled &&
                                canEnableWeekdaySchedule(settings)
                              }
                              readOnly={
                                settings.weekdaySchedule.enabled &&
                                canEnableWeekdaySchedule(settings)
                              }
                              onChange={(e) => {
                                if (
                                  settings.weekdaySchedule.enabled &&
                                  canEnableWeekdaySchedule(settings)
                                ) {
                                  return;
                                }
                                const n = parseInt(e.target.value, 10);
                                setSettings((s) => ({
                                  ...s,
                                  requiredResponseCount:
                                    Number.isFinite(n) && n >= 1 ? n : 1,
                                }));
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  <div className={style.settingsItemRow}>
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.own")}</span>
                        <SettingsHint text={t("builder.settings.ownHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={settings.showOwnResponse}
                        onChange={(v) =>
                          setSettings((s) => ({ ...s, showOwnResponse: v }))
                        }
                      />
                      <span className={style.settingsToggleText}>
                        {settings.showOwnResponse ? t("builder.settings.allow") : t("builder.settings.disallow")}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              <section
                className={style.settingsSection}
                data-settings-section="grading"
              >
                <h4 className={style.settingsSectionTitle}>{t("builder.section.grading")}</h4>
                <div className={style.settingsSectionBody}>
                  <div className={style.settingsItemRow}>
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.quiz")}</span>
                        <SettingsHint text={t("builder.settings.quizHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={settings.quizMode}
                        onChange={(v) =>
                          setSettings((s) => ({
                            ...s,
                            quizMode: v,
                            assessmentMode: v ? false : s.assessmentMode,
                          }))
                        }
                      />
                      <span className={style.settingsToggleText}>
                        {settings.quizMode ? t("builder.settings.on") : t("builder.settings.off")}
                      </span>
                    </div>
                  </div>
                  {settings.quizMode && (
                    <div className={style.settingsNested}>
                      <div className={style.settingsNestedRow}>
                        <div className={style.settingsLabelRow}>
                          <span className={style.settingsNestedLabel}>
                            {t("builder.settings.scoreReveal")}
                          </span>
                          <SettingsHint text={t("builder.settings.scoreRevealHint")} />
                        </div>
                        <div className={style.settingsNestedControl}>
                          <select
                            className={style.settingsNestedSelect}
                            value={settings.quizSettings.scoreReveal}
                            onChange={(e) =>
                              setSettings((s) => ({
                                ...s,
                                quizSettings: {
                                  ...s.quizSettings,
                                  scoreReveal: e.target
                                    .value as TQuizSettings["scoreReveal"],
                                },
                              }))
                            }
                          >
                            <option value="immediately">{t("builder.settings.immediately")}</option>
                            <option value="afterDeadline">{t("builder.settings.afterDeadline")}</option>
                            <option value="never">{t("builder.settings.never")}</option>
                          </select>
                        </div>
                      </div>
                      <div className={style.settingsNestedRow}>
                        <div className={style.settingsLabelRow}>
                          <span className={style.settingsNestedLabel}>
                            {t("builder.settings.answerReveal")}
                          </span>
                          <SettingsHint text={t("builder.settings.answerRevealHint")} />
                        </div>
                        <div className={style.settingsNestedControl}>
                          <select
                            className={style.settingsNestedSelect}
                            value={settings.quizSettings.answerReveal}
                            onChange={(e) =>
                              setSettings((s) => ({
                                ...s,
                                quizSettings: {
                                  ...s.quizSettings,
                                  answerReveal: e.target
                                    .value as TQuizSettings["answerReveal"],
                                },
                              }))
                            }
                          >
                            <option value="immediately">{t("builder.settings.immediately")}</option>
                            <option value="afterDeadline">{t("builder.settings.afterDeadline")}</option>
                            <option value="never">{t("builder.settings.never")}</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}
                  <div className={style.settingsItemRow}>
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.assessment")}</span>
                        <SettingsHint text={t("builder.settings.assessmentHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={settings.assessmentMode}
                        onChange={(v) =>
                          setSettings((s) => ({
                            ...s,
                            assessmentMode: v,
                            quizMode: v ? false : s.quizMode,
                            assessmentSettings:
                              s.assessmentSettings || defaultAssessmentSettings(),
                          }))
                        }
                      />
                      <span className={style.settingsToggleText}>
                        {settings.assessmentMode ? t("builder.settings.on") : t("builder.settings.off")}
                      </span>
                    </div>
                  </div>
                  {settings.assessmentMode && (
                    <div className={style.settingsNested}>
                      <div className={style.settingsRubricsBlock}>
                        <div className={style.settingsRubricsHeader}>
                          <div className={style.settingsRubricsHeaderText}>
                            <span className={style.settingsRubricsTitle}>
                              {t("builder.settings.rubrics")}
                            </span>
                            {rubrics.length === 0 && (
                              <span className={style.settingsRubricsHint}>
                                {t("builder.settings.rubricsIntro")}
                              </span>
                            )}
                          </div>
                          <div
                            className={style.settingsRubricsHeaderActions}
                            ref={rubricTemplateRef}
                          >
                            <input
                              ref={rubricImportRef}
                              type="file"
                              accept=".json,application/json"
                              style={{ display: "none" }}
                              onChange={importRubrics}
                            />
                            <button
                              type="button"
                              className={style.settingsRubricsAddBtn}
                              onClick={() => rubricImportRef.current?.click()}
                            >
                              {t("builder.settings.import")}
                            </button>
                            {rubrics.length > 0 && (
                              <button
                                type="button"
                                className={style.settingsRubricsAddBtn}
                                onClick={exportRubrics}
                              >
                                {t("builder.settings.export")}
                              </button>
                            )}
                            <button
                              type="button"
                              className={style.settingsRubricsAddBtn}
                              onClick={() =>
                                setShowRubricTemplates((v) => !v)
                              }
                            >
                              {t("builder.settings.addRubric")}
                            </button>
                            {showRubricTemplates && (
                              <div className={style.settingsRubricTemplateMenu}>
                                <button
                                  type="button"
                                  className={style.settingsRubricTemplateItem}
                                  onClick={() => addRubricFromTemplate("three")}
                                >
                                  <strong>{t("builder.rubric.threeTitle")}</strong>
                                  <span>{t("builder.settings.tplThreeDesc")}</span>
                                </button>
                                <button
                                  type="button"
                                  className={style.settingsRubricTemplateItem}
                                  onClick={() => addRubricFromTemplate("pass")}
                                >
                                  <strong>{t("builder.settings.tplPassTitle")}</strong>
                                  <span>{t("builder.settings.tplPassDesc")}</span>
                                </button>
                                <button
                                  type="button"
                                  className={style.settingsRubricTemplateItem}
                                  onClick={() => addRubricFromTemplate("blank")}
                                >
                                  <strong>{t("builder.settings.tplBlank")}</strong>
                                  <span>{t("builder.settings.tplBlankDesc")}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        {rubrics.map((rubric, ri) => {
                          const expanded =
                            rubrics.length === 1 ||
                            expandedRubricIds.has(rubric.id);
                          const isDragging = rubricDragIndex === ri;
                          const isDragOver = rubricDragOverIndex === ri;
                          return (
                            <div
                              key={rubric.id}
                              className={`${style.settingsRubricCard}${
                                isDragging
                                  ? ` ${style.settingsRubricCardDragging}`
                                  : ""
                              }${
                                isDragOver
                                  ? ` ${style.settingsRubricCardDragOver}`
                                  : ""
                              }`}
                              onDragOver={(e) => {
                                e.preventDefault();
                                if (rubricDragIndex == null) return;
                                setRubricDragOverIndex(ri);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                if (rubricDragIndex == null) return;
                                moveRubric(rubricDragIndex, ri);
                                setRubricDragIndex(null);
                                setRubricDragOverIndex(null);
                              }}
                            >
                              <div className={style.settingsRubricCardTop}>
                                <button
                                  type="button"
                                  className={style.settingsRubricDragHandle}
                                  title={t("builder.field.drag")}
                                  draggable
                                  onDragStart={(e) => {
                                    setRubricDragIndex(ri);
                                    e.dataTransfer.effectAllowed = "move";
                                    e.dataTransfer.setData(
                                      "text/plain",
                                      String(ri)
                                    );
                                  }}
                                  onDragEnd={() => {
                                    setRubricDragIndex(null);
                                    setRubricDragOverIndex(null);
                                  }}
                                >
                                  <MI icon="drag_indicator" size={18} />
                                </button>
                                {rubrics.length > 1 && (
                                  <button
                                    type="button"
                                    className={style.settingsRubricCollapseBtn}
                                    aria-label={
                                      expanded ? t("builder.settings.collapse") : t("builder.settings.expand")
                                    }
                                    onClick={() =>
                                      toggleRubricExpanded(rubric.id)
                                    }
                                  >
                                    {expanded ? "▲" : "▼"}
                                  </button>
                                )}
                                <input
                                  className={style.settingsRubricTitleInput}
                                  value={rubric.title}
                                  onChange={(e) => {
                                    const title = e.target.value;
                                    setRubrics((prev) =>
                                      prev.map((r, i) =>
                                        i === ri ? { ...r, title } : r
                                      )
                                    );
                                  }}
                                  onFocus={() => {
                                    if (rubrics.length > 1) {
                                      setExpandedRubricIds(
                                        new Set([rubric.id])
                                      );
                                    }
                                  }}
                                />
                                <span className={style.settingsRubricSummaryChip}>
                                  {rubricSummaryText(rubric)}
                                </span>
                                <div className={style.settingsRubricCardActions}>
                                  <button
                                    type="button"
                                    className={style.settingsRubricGhostBtn}
                                    onClick={() => duplicateRubric(ri)}
                                  >
                                    {t("builder.settings.duplicate")}
                                  </button>
                                  <button
                                    type="button"
                                    className={style.settingsRubricGhostBtn}
                                    onClick={() => {
                                      setRubrics((prev) =>
                                        prev.filter((_, i) => i !== ri)
                                      );
                                      setExpandedRubricIds((prev) => {
                                        const next = new Set(prev);
                                        next.delete(rubric.id);
                                        return next;
                                      });
                                    }}
                                  >
                                    {t("builder.action.delete")}
                                  </button>
                                </div>
                              </div>
                              {expanded && (
                                <div className={style.settingsRubricCardBody}>
                                  <table className={style.settingsRubricTable}>
                                    <thead>
                                      <tr>
                                        <th className={style.settingsRubricLevelDragCell} />
                                        <th className={style.settingsRubricThLevel}>
                                          {t("builder.settings.colLevel")}
                                        </th>
                                        <th className={style.settingsRubricThDesc}>
                                          {t("builder.settings.colDesc")}
                                        </th>
                                        <th className={style.settingsRubricThPoints}>
                                          {t("builder.settings.colPoints")}
                                        </th>
                                        <th className={style.settingsRubricThActions} />
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(rubric.levels || []).map((level, li) => {
                                        const levelDragging =
                                          levelDrag?.rubricId === rubric.id &&
                                          levelDrag.index === li;
                                        const levelOver =
                                          levelDragOver?.rubricId ===
                                            rubric.id &&
                                          levelDragOver.index === li;
                                        return (
                                          <tr
                                            key={level.id}
                                            className={`${
                                              levelDragging
                                                ? style.settingsRubricLevelDragging
                                                : ""
                                            }${
                                              levelOver
                                                ? ` ${style.settingsRubricLevelDragOver}`
                                                : ""
                                            }`}
                                            onDragOver={(e) => {
                                              e.preventDefault();
                                              if (
                                                !levelDrag ||
                                                levelDrag.rubricId !== rubric.id
                                              )
                                                return;
                                              setLevelDragOver({
                                                rubricId: rubric.id,
                                                index: li,
                                              });
                                            }}
                                            onDrop={(e) => {
                                              e.preventDefault();
                                              if (
                                                !levelDrag ||
                                                levelDrag.rubricId !== rubric.id
                                              )
                                                return;
                                              moveLevel(
                                                rubric.id,
                                                levelDrag.index,
                                                li
                                              );
                                              setLevelDrag(null);
                                              setLevelDragOver(null);
                                            }}
                                          >
                                            <td
                                              className={
                                                style.settingsRubricLevelDragCell
                                              }
                                            >
                                              <button
                                                type="button"
                                                className={
                                                  style.settingsRubricDragHandle
                                                }
                                                title={t("builder.field.drag")}
                                                draggable
                                                onDragStart={(e) => {
                                                  setLevelDrag({
                                                    rubricId: rubric.id,
                                                    index: li,
                                                  });
                                                  e.dataTransfer.effectAllowed =
                                                    "move";
                                                }}
                                                onDragEnd={() => {
                                                  setLevelDrag(null);
                                                  setLevelDragOver(null);
                                                }}
                                              >
                                                <MI
                                                  icon="drag_indicator"
                                                  size={16}
                                                />
                                              </button>
                                            </td>
                                            <td>
                                              <input
                                                className={
                                                  style.settingsRubricLevelInput
                                                }
                                                placeholder={t("builder.settings.colLevel")}
                                                value={level.label}
                                                onChange={(e) => {
                                                  const label = e.target.value;
                                                  setRubrics((prev) =>
                                                    prev.map((r, i) =>
                                                      i !== ri
                                                        ? r
                                                        : {
                                                            ...r,
                                                            levels: r.levels.map(
                                                              (l, j) =>
                                                                j === li
                                                                  ? {
                                                                      ...l,
                                                                      label,
                                                                    }
                                                                  : l
                                                            ),
                                                          }
                                                    )
                                                  );
                                                }}
                                              />
                                            </td>
                                            <td>
                                              <input
                                                className={
                                                  style.settingsRubricLevelInput
                                                }
                                                placeholder={t("builder.settings.descPlaceholder")}
                                                value={level.description || ""}
                                                onChange={(e) => {
                                                  const description =
                                                    e.target.value;
                                                  setRubrics((prev) =>
                                                    prev.map((r, i) =>
                                                      i !== ri
                                                        ? r
                                                        : {
                                                            ...r,
                                                            levels: r.levels.map(
                                                              (l, j) =>
                                                                j === li
                                                                  ? {
                                                                      ...l,
                                                                      description,
                                                                    }
                                                                  : l
                                                            ),
                                                          }
                                                    )
                                                  );
                                                }}
                                              />
                                            </td>
                                            <td>
                                              <input
                                                className={
                                                  style.settingsRubricLevelPoints
                                                }
                                                type="number"
                                                placeholder={t("builder.quiz.pointsUnit")}
                                                value={level.points ?? ""}
                                                onChange={(e) => {
                                                  const raw = e.target.value;
                                                  const points =
                                                    raw === ""
                                                      ? undefined
                                                      : Number(raw);
                                                  setRubrics((prev) =>
                                                    prev.map((r, i) =>
                                                      i !== ri
                                                        ? r
                                                        : {
                                                            ...r,
                                                            levels: r.levels.map(
                                                              (l, j) =>
                                                                j === li
                                                                  ? {
                                                                      ...l,
                                                                      points,
                                                                    }
                                                                  : l
                                                            ),
                                                          }
                                                    )
                                                  );
                                                }}
                                              />
                                            </td>
                                            <td>
                                              <button
                                                type="button"
                                                className={
                                                  style.settingsRubricGhostBtn
                                                }
                                                aria-label={t("builder.settings.removeLevel")}
                                                onClick={() =>
                                                  setRubrics((prev) =>
                                                    prev.map((r, i) =>
                                                      i !== ri
                                                        ? r
                                                        : {
                                                            ...r,
                                                            levels:
                                                              r.levels.filter(
                                                                (_, j) =>
                                                                  j !== li
                                                              ),
                                                          }
                                                    )
                                                  )
                                                }
                                              >
                                                ×
                                              </button>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                  <button
                                    type="button"
                                    className={style.settingsRubricAddLevel}
                                    onClick={() =>
                                      setRubrics((prev) =>
                                        prev.map((r, i) =>
                                          i !== ri
                                            ? r
                                            : {
                                                ...r,
                                                levels: [
                                                  ...r.levels,
                                                  {
                                                    id: crypto.randomUUID(),
                                                    label: t("builder.settings.newLevel"),
                                                    description: "",
                                                    points: 0,
                                                  },
                                                ],
                                              }
                                        )
                                      )
                                    }
                                  >
                                    {t("builder.settings.addLevel")}
                                  </button>
                                  <div className={style.settingsRubricPreview}>
                                    <div
                                      className={style.settingsRubricPreviewLabel}
                                    >
                                      {t("builder.settings.preview")}
                                    </div>
                                    <select
                                      className={style.settingsRubricPreviewSelect}
                                      defaultValue=""
                                      aria-label={t("builder.settings.preview")}
                                    >
                                      <option value="" disabled>
                                        {t("builder.settings.pickLevel")}
                                      </option>
                                      {(rubric.levels || []).map((l) => (
                                        <option key={l.id} value={l.id}>
                                          {l.label || t("builder.unnamed.field")}
                                          {l.points != null
                                            ? t("builder.settings.levelPoints", { points: l.points })
                                            : ""}
                                        </option>
                                      ))}
                                    </select>
                                    <div
                                      className={style.settingsRubricPreviewChips}
                                    >
                                      {(rubric.levels || []).map((l) => (
                                        <span
                                          key={l.id}
                                          className={
                                            style.settingsRubricPreviewChip
                                          }
                                          title={l.description || undefined}
                                        >
                                          {l.label || t("builder.unnamed.field")}
                                          {l.points != null
                                            ? `(${l.points})`
                                            : ""}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section
                className={style.settingsSection}
                data-settings-section="approval"
              >
                <h4 className={style.settingsSectionTitle}>
                  {t("builder.section.approval")}
                  <SettingsHint text={t("builder.settings.approvalHint")} />
                </h4>
                <div className={style.settingsSectionBody}>
                  <ApprovalGroupSettings
                    groups={approvalGroups}
                    approvalCandidates={approvalCandidates}
                    circulationCandidates={circulationCandidatesForBoard(
                      board,
                      boardMembers
                    )}
                    onChange={setApprovalGroups}
                  />
                </div>
              </section>

              <section
                className={style.settingsSection}
                data-settings-section="access"
              >
                <h4 className={style.settingsSectionTitle}>
                  {t("builder.section.access")}
                  <SettingsHint text={t("builder.settings.accessHint")} />
                </h4>
                <div className={style.settingsSectionBody}>
                  <div
                    className={`${style.settingsItemRow} ${
                      restrictMembers ? style.settingsItemRowOpen : ""
                    }`}
                  >
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.members")}</span>
                        <SettingsHint text={t("builder.settings.membersHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={restrictMembers}
                        onChange={(v) => setRestrictMembers(v)}
                      />
                      <span className={style.settingsToggleText}>
                        {restrictMembers ? t("builder.settings.custom") : t("builder.settings.sameAsBoard")}
                      </span>
                    </div>
                  </div>
                  {restrictMembers && (
                    <div className={style.formAccessBlock}>
                      <div className={style.formAccessField}>
                        <span className={style.formAccessSubLabel}>{t("builder.settings.role")}</span>
                        <AccessGroupChips
                          value={memberGroups}
                          onToggle={(id) =>
                            setMemberGroups((prev) => ({
                              ...prev,
                              [id]: !prev[id],
                            }))
                          }
                        />
                      </div>
                      <div className={style.formAccessField}>
                        <span className={style.formAccessSubLabel}>{t("builder.settings.people")}</span>
                        <MemberInvitePicker
                          members={boardMembers}
                          selectedIds={memberIds}
                          onChange={setMemberIds}
                          emptyText={t("builder.settings.noMembers")}
                        />
                      </div>
                    </div>
                  )}
                  <div
                    className={`${style.settingsItemRow} ${
                      restrictWriters ? style.settingsItemRowOpen : ""
                    }`}
                  >
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.writers")}</span>
                        <SettingsHint text={t("builder.settings.writersHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={restrictWriters}
                        onChange={(v) => setRestrictWriters(v)}
                      />
                      <span className={style.settingsToggleText}>
                        {restrictWriters ? t("builder.settings.custom") : t("builder.settings.sameAsBoard")}
                      </span>
                    </div>
                  </div>
                  {restrictWriters && (
                    <div className={style.formAccessBlock}>
                      <div className={style.formAccessField}>
                        <span className={style.formAccessSubLabel}>{t("builder.settings.role")}</span>
                        <AccessGroupChips
                          value={writerGroups}
                          allowed={restrictMembers ? memberGroups : undefined}
                          onToggle={(id) =>
                            setWriterGroups((prev) => ({
                              ...prev,
                              [id]: !prev[id],
                            }))
                          }
                        />
                      </div>
                      <div className={style.formAccessField}>
                        <span className={style.formAccessSubLabel}>{t("builder.settings.people")}</span>
                        {restrictMembers && memberIds.length === 0 ? (
                          <p className={style.formAccessEmpty}>
                            {t("builder.settings.writersEmpty")}
                          </p>
                        ) : (
                          <MemberInvitePicker
                            members={
                              restrictMembers
                                ? boardMembers.filter((m) =>
                                    memberIds.includes(String(m.user))
                                  )
                                : boardMembers
                            }
                            selectedIds={writerIds}
                            onChange={setWriterIds}
                            emptyText={t("builder.settings.noMembers")}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section
                className={style.settingsSection}
                data-settings-section="operation"
              >
                <h4 className={style.settingsSectionTitle}>{t("builder.section.operation")}</h4>
                <div className={style.settingsSectionBody}>
                  <div className={style.settingsItemRow}>
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.direct")}</span>
                        <SettingsHint text={t("builder.settings.directHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={settings.directInputMode}
                        onChange={(v) => // 켜면 응답에만 쓰는 설정을 끈다(#2635)
                          setSettings((s) => ({ ...s, directInputMode: v, ...(v ? { requiredMode: false, allowMultipleResponses: false, allowResubmit: false } : {}) }))
                        }
                      />
                      <span className={style.settingsToggleText}>
                        {settings.directInputMode ? t("builder.settings.on") : t("builder.settings.off")}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              <section
                className={style.settingsSection}
                data-settings-section="visibility"
              >
                <h4 className={style.settingsSectionTitle}>{t("builder.section.visibility")}</h4>
                <div className={style.settingsSectionBody}>
                  <div className={style.settingsItemRow}>
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>{t("builder.settings.share")}</span>
                        <SettingsHint text={t("builder.settings.shareHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={settings.shareResponses}
                        onChange={(v) =>
                          setSettings((s) => ({ ...s, shareResponses: v }))
                        }
                      />
                      <span className={style.settingsToggleText}>
                        {settings.shareResponses ? t("builder.settings.public") : t("builder.settings.private")}
                      </span>
                    </div>
                  </div>
                  <div className={style.settingsItemRow}>
                    <div className={style.settingsItemText}>
                      <div className={style.settingsLabelRow}>
                        <span className={style.settingsLabel}>
                          {t("builder.settings.ownerFields")}
                        </span>
                        <SettingsHint text={t("builder.settings.ownerFieldsHint")} />
                      </div>
                    </div>
                    <div className={style.settingsToggle}>
                      <ToggleSwitch
                        checked={settings.showOwnerFields}
                        onChange={(v) =>
                          setSettings((s) => ({ ...s, showOwnerFields: v }))
                        }
                      />
                      <span className={style.settingsToggleText}>
                        {settings.showOwnerFields ? t("builder.settings.public") : t("builder.settings.private")}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}

        {builderTab === "form" && (
          <div className={style.formFieldsWithToolbar}>
            <div className={style.formFieldsList}>
              {fields.map((field, index) => {
                const isActive = activeFieldId === field._id;
                const isDragging = dragFromIndex === index;
                const showLineBefore =
                  dragOverIndex === index && dragFromIndex !== index;
                const showLineAfter =
                  dragOverIndex === index + 1 &&
                  dragFromIndex !== index &&
                  dragFromIndex !== index + 1;
                return (
                  <div
                    key={field._id}
                    data-field-id={field._id}
                    className={`${style.fieldCardRow} ${
                      showLineBefore ? style.fieldCardRowDragOverBefore : ""
                    } ${
                      showLineAfter ? style.fieldCardRowDragOverAfter : ""
                    } ${isDragging ? style.fieldCardRowDragging : ""}`}
                    onDragOver={(e) => handleFieldDragOver(e, index)}
                    onDrop={(e) => handleFieldDrop(e, index)}
                  >
                    <div
                      data-field-card
                      className={`${style.fieldCardGf} ${
                        isActive
                          ? style.fieldCardActive
                          : style.fieldCardInactive
                      }`}
                      onClick={() => {
                        if (!isActive) setActiveFieldId(field._id);
                      }}
                    >
                      {isActive ? (
                        renderActiveField(field, index)
                      ) : (
                        <div className={style.fieldCollapsedContent}>
                          <div className={style.fieldCollapsedMain}>
                            <span
                              className={style.dragDots}
                              draggable
                              title={t("builder.field.drag")}
                              onDragStart={(e) =>
                                handleFieldDragStart(e, index)
                              }
                              onDragEnd={handleFieldDragEnd}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MI icon="drag_indicator" size={18} />
                            </span>
                            {isModernStyle ? (
                              <span className={style.fieldNumber}>
                                {index + 1}
                              </span>
                            ) : (
                              <span
                                className={style.fieldCollapsedIcon}
                                aria-hidden
                              >
                                <MI
                                  icon={FIELD_TYPE_ICONS[field.type]}
                                  size={18}
                                />
                              </span>
                            )}
                            <span className={style.fieldCollapsedLabel}>
                              {fieldDisplayLabel(field)}
                              {field.required && (
                                <span className={style.requiredMark}> *</span>
                              )}
                            </span>
                          </div>
                          <span className={style.fieldCollapsedType}>
                            {fieldTypeLabel(field.type)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {renderFloatingToolbar()}
          </div>
        )}
        {isModernStyle && (
          <div
            className={style.builderSaveBar}
            role="toolbar"
            aria-label={t("builder.action.save")}
          >
            {saveActions}
          </div>
        )}
      </div>

      {showTracker && currentFormId && (
        <AltSubmissionTracker
          form={{ _id: currentFormId, title } as TAltForm}
          onClose={() => setShowTracker(false)}
        />
      )}

      {showDeleteConfirm && (
        <Popup
          title={t("builder.delete.title")}
          setState={(v: boolean) => {
            if (!v && !isDeleting) setShowDeleteConfirm(false);
          }}
          closeBtn={!isDeleting}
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
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isDeleting}
              >
                {t("builder.delete.cancel")}
              </Button>
              <Button
                type="ghost"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                style={{ color: "var(--status-error)" }}
              >
                {isDeleting ? t("builder.delete.deleting") : t("builder.action.delete")}
              </Button>
            </div>
          }
        >
          <div style={{ padding: "8px 4px", lineHeight: 1.6 }}>
            <div
              style={{
                marginBottom: 12,
                padding: "10px 12px",
                borderRadius: 8,
                background: "var(--status-error-bg)",
                color: "var(--status-error)",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {t("builder.delete.warning")}
            </div>
            <UserTextTrans
              t={t}
              i18nKey="builder.delete.confirm"
              values={{ title: title || t("builder.delete.fallbackTitle") }}
              components={{ b: <strong /> }}
            />
            <br />
            <span style={{ color: "var(--text-color-2)", fontSize: 13 }}>
              {t("builder.delete.note")}
            </span>
          </div>
        </Popup>
      )}
      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />
    </div>
  );
};

export default AltFormBuilder;
