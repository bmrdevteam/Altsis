import useDriveAttach from "components/drive/attach/useDriveAttach";
import { ALTER_FILE_ACCEPT, isAcceptedAlterFile, isAlterFileName } from "utils/alterFiles";
import i18n from "i18n";
import {
  ClipboardEvent,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { droppedActivityFieldLabels } from "utils/activityDraft";
import { useLocation } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import { useAppNavigate } from "hooks/useAppNavigate";
import { evalDraftPath, stashEvalDraft } from "utils/alterPendingEvalDraft";
import { TAlterSkillId, TFormFileItem, useAlter } from "contexts/alterContext";
import {
  ConversationOpenResult,
  conversationPicks,
  chooseConversationToRestore,
  conversationOpenError,
  readActiveConversation,
  shouldForgetStoredConversation,
  writeActiveConversation,
} from "./alterUi/activeConversation";
import { failedTurnConversationId } from "./alterUi/failedTurn";
import {
  confirmationCardState, closeReplaced,
  confirmationDetails,
  confirmationIsDanger,
  confirmationStallMs, confirmationBusyLine, confirmationWaitTries,
  saveUnconfirmed,
} from "./alterUi/confirmationCard";
import { confirmSummary, runButtonName } from "./alterUi/confirmLabels";
import ConfirmationDetails from "./alterUi/ConfirmationDetails";
import ClosedCardSummary from "./alterUi/ClosedCardSummary";
import OriginalText, { WithOriginal } from "./alterUi/OriginalText";
import SaveCheckRow from "./alterUi/SaveCheckRow";
import AskCard from "./alterUi/AskCard";
import { screenLabel } from "./alterUi/screenLabel";
import { notice, noticeBubble, noticeScreen, resultOriginal, shownContent, shownConversationTitle, type TLocalNotice } from "./alterUi/localNotice";
import { conversationListTitle, formatAlterListTime, formatBubbleTime, listScreenTag, normalizeSkillId, skillLabel } from "./alterUi/conversationLabels";
import AiTaskCard from "./alterUi/AiTaskCard";
import AiTaskChip, { AiTaskReviseButton } from "./alterUi/AiTaskChip";
import ModeChip from "./alterUi/ModeChip";
import { AI_TASK_NAME, planGoName, aiTaskMessageForAnswer, aiTaskOf, modeSkill, planAiTaskMode, reviseFromScreen, type TAiTaskMode } from "./alterUi/aiTask";
import { notifyAlterRefresh } from "./alterUi/alterRefresh";
import { redeemConfirmation, waitForConfirmationResult } from "./alterUi/confirmationApi";
import { resumeLabelShown, useConfirmationResume } from "./alterUi/useConfirmationResume";
import { useAskConfirm } from "./alterUi/useAskConfirm";
import { useTaskResume } from "./alterUi/useTaskResume";
import OpenTasksChip, { tasksRefreshKey } from "./alterUi/OpenTasksChip";
import { takeCarriedAsk } from "./alterUi/carriedAsk";
import { gradingContextForAgent } from "./alterUi/gradingContext";
import GeneratedImageCard from "./alterUi/GeneratedImageCard";
import { askAnswerShown, askCardOf, askedBefore, listPreviewShown, withoutAskHistory } from "./alterUi/askCard";
import { formApplyPlan } from "./alterUi/formApply";
import { formDraftSendBlock } from "./alterUi/formDraftSend";
import {
  isSchoolWorkChip,
  canUseSchoolWorkChips,
  nextSkillOnChipClick,
  visibleSkillChips,
  unifySkill,
} from "./alterUi/visibleSkillChips";
import { friendlyAlterError, readAlterSse } from "./alterUi/sse";
import { alterErrorText } from "./alterUi/alterError";
import { cutTurnNext, SSE_SILENCE_MS, waitForTurnAnswer } from "./alterUi/turnRecovery";
import { draftParts } from "./alterUi/draftParts";
import DraftDestinationRow from "./alterUi/DraftDestinationRow";
import ThinkingLine, { foldStep, keptSteps, shownSteps, type TThinkingStep } from "./alterUi/ThinkingLine";
import { documentDraftBase, lastSyllabusItems, pastesDocument } from "./alterUi/documentDraftBase";
import { isSourceDraft, isSourceSkill, putSourceDraft, skillOfPage, sourcePut, type TDraftDone } from "./alterUi/sourceDraft";
import useSourceAutoPut from "./alterUi/useSourceAutoPut";
import useOpenSourceSkill, { agentKeepsOut } from "./alterUi/useOpenSourceSkill";
import useDeckPrep from "./alterUi/useDeckPrep";
import useSheetPrep from "./alterUi/useSheetPrep";
import useSitePrep from "./alterUi/useSitePrep";
import useLookPrep from "./alterUi/useLookPrep";
import { documentMarkdown, styledBase } from "./alterUi/styledDocument";
import { aiTaskAnswerTaker, storedRowToMessage, type ChatMessage, type StoredAlterRow, type TAlterAttachment } from "./alterUi/chatMessage";
import OutcomeLine from "./alterUi/OutcomeLine"; // 턴 결과 상태 줄(계획 2단계)
import {
  TBoardLike,
  TPendingDraftApply,
  canApplyHere,
  destinationPath,
  destinationState,
  draftDestinationKind,
  isPendingApplyFresh,
  wantsBoardPlacement,
} from "./alterUi/draftDestination";
import {
  FIRST_RESPONSE_TIMEOUT_MS,
  describeSendFailure,
  messageLengthError,
  messageLengthNote,
  statusFailureText,
  isGatewayRestart,
  GATEWAY_RETRY_DELAYS_MS,
  gatewayRetryStep,
} from "./alterUi/sendFailure";
import useAPIv2 from "hooks/useAPIv2";
import { isEmptyEval } from "utils/evaluationCsv";
import { TAlterConversation } from "types/alterChat";
import { TMyAiUsage } from "types/dashboard";
import AiUsageBar from "components/ai/AiUsageBar";
import Button from "components/button/Button";
import { getUsageMeter } from "utils/aiUsageMeter";
import { FORM_RESPONSE_WRITABLE_TYPES } from "utils/formResponseDraft";
import { canAccessAlterLibrary } from "pages/alterLibrary/libraryAccess";
import { isAlterStudent } from "pages/boards/altBoard/formAiPermission";
import Svg from "assets/svg/Svg";
import {
  ChatPanelShell,
  ChatPanelHeader,
  ChatEmptyState,
  ChatListRow,
  ChatMessageBubble,
  ChatInputBar,
  chatUiStyle,
} from "./chatUi";
import {
  AlterAssistantBody, ALTER_COMPOSE_CHANNEL,
  EVAL_DRAFT_DEFAULT_BATCH,
  EVAL_DRAFT_MAX,
  SkillDraftResult,
  SkillPrepDock,
  isActivityDraft,
  isArchiveDraft,
  isAssessmentGradeDraft,
  isDocumentDraft,
  isEvalDraft,
  isEvalDraftPage,
  isFormDraft,
  isFormResponseDraft,
  isSyllabusDraft,
  prepKindFromSkill,
  SKILL_TONE_KEY,
  alterModeLabel,
  alterModeTitle,
  askingSkill,
  resolveSendSkill,
  reviewsDocument,
  asksInsteadOfDrafting, copiesActivity, screenIds,
  buildPrepSummaryParts,
  buildRefineContentExcerpt,
  canActivateRefinePrompt,
  shouldDefaultCollapsePrep,
  docTypeLabel,
  activityFormTypeLabel,
  adminFormTypeLabel,
  useAlterGuidelineLibrary,
  AlterGuideLinks,
  SKILL_LABEL,
  isDraftPrepSkill,
  hasPrepResult,
  buildHistoryForSkill,
  setupCardTitle,
  buildSetupPayload,
  canStartPrep,
  composerAction, followUpSkill,
  resolveServerSetup,
  setupCardIntro,
  startBlockReason,
  alterStarState,
  ALTER_STAR_ANSWER_MS,
  SkillSetupCard,
  type SetupSnapshot,
  type TAlterSetup,
  type TAlterDraftResult,
  skillChipHint,
  skillDisplayName,
  skillName,
} from "./alterUi";
import { formSaveErrorNotice } from "./alterUi/formSaveError";
import { pastResponsesContext, pastResponsesShown, usePastResponses } from "./alterUi/usePastResponses";
import { planFormFileAttach } from "./alterUi/formFileAttach";
import { DraftCardActionsContext, type TDraftCardActions } from "./alterUi/draftCardActions";
import { applyPolicyForDraft } from "./alterUi/draftUi";
import type { TSearchSeasonScope } from "./alterUi/types";
import { ALTER_CHAT_SNAPSHOT_PROFILES } from "utils/alterChatSnapshot";
import AlterStarIcon from "./AlterStarIcon";
import style from "./Alter.module.scss";
import {
  customSkillLabel,
  customSkillRequestFields,
  keepPickedSkill,
} from "./alterUi/customSkillPick";
import { TScheduleProposal, scheduleConfirmBody } from "./alterUi/scheduleProposal";
import ScheduleProposalCard from "./alterUi/ScheduleProposalCard";
import { createRunView } from "./alterUi/runView";
import {
  navScreenName,
  readOpenPopupSnapshot,
  readScreenSnapshot,
  screenHeading,
  withOpenPopup,
  withScreenText,
} from "utils/alterScreenText";
import { SidebarData, navTKo } from "layout/sidebar/SidebarData";

/** 기본 스냅샷 한도(50)를 넘길 때만 「데이터 확대」뱃지를 노출 */
const DATA_EXPAND_BADGE_MIN_TOTAL =
  ALTER_CHAT_SNAPSHOT_PROFILES.default.MAX_ITEMS;

const alterApiBase = () => `${process.env.REACT_APP_SERVER_URL}/api/ai`;

const showsPrepDock = (skill: TAlterSkillId) =>
  isDraftPrepSkill(skill) || skill === "search";

const skillToneClass = (skill?: string) =>
  style[SKILL_TONE_KEY[normalizeSkillId(skill)]];

type Props = {
  onClose: () => void;
};

const AlterPanel = ({ onClose }: Props) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const navigate = useAppNavigate();
  const {
    currentSeason,
    currentRegistration,
    currentSchool,
    currentUser,
  } = useAuth();
  const { AIAPI, FormAPI, AlterSkillAPI, BoardAPI } = useAPIv2();
  const {
    pageContext,
    isFullscreen,
    isOpen,
    toggleFullscreen,
    setIsWorking: setAlterWorking,
    setHasBackgroundResult,
    pendingConversationId,
    clearPendingConversation,
  } = useAlter();

  // 학생 모드는 에이전트 대화만 쓴다(본인 일정·리마인더·사용법).
  const studentMode = isAlterStudent({
    role: currentRegistration?.role,
    user: currentUser,
    schoolId: currentSchool?._id,
  });
  const suggested = useMemo(
    () =>
      studentMode
        ? (["agent"] as TAlterSkillId[])
        : pageContext?.suggestedSkills?.length
          ? pageContext.suggestedSkills
          : (["chat"] as TAlterSkillId[]),
    [pageContext?.suggestedSkills, studentMode]
  );

  const [selectedSkill, setSelectedSkill] = useState<TAlterSkillId>(
    suggested[0] || "agent"
  );
  // 설정에서 만든 Alter 스킬. 고르면 에이전트 턴에 그 스킬 id를 붙여 보낸다.
  const [customSkills, setCustomSkills] = useState<{ _id: string; name: string }[]>([]);
  const [pickedCustomSkill, setPickedCustomSkill] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  /** 진행·취소·반영을 누른 뒤 서버 답을 기다리는 확인 카드 id */
  const [busyConfirmIds, setBusyConfirmIds] = useState<Set<string>>(() => new Set());
  /** 확인 카드별 실패 문구. 위쪽 오류 줄 대신 카드 안에 보인다. */
  const [confirmErrors, setConfirmErrors] = useState<Record<string, string>>({});
  const confirmErrorOriginals = useRef<Record<string, string>>({}); // 다른 언어 화면에 옮기지 못한 실패 까닭의 원문(펼쳐 본다)
  /** 다른 화면으로 옮겨 채우기를 기다리는 초안(보드 새 활동·새 글). */
  const [pendingApply, setPendingApply] = useState<TPendingDraftApply | null>(null);
  const [draft, setDraft] = useState("");
  const location = useLocation();
  // 화면 문맥을 등록하지 않은 화면의 이름(메뉴 이름, 없으면 본문 제목). 배지와 서버에 보내는 화면 이름에 쓴다(#806 #812).
  const navItems = SidebarData(currentUser?.auth, currentRegistration?.role, navTKo) || []; // Alter에 보내는 화면 이름은 한국어
  const navName = navScreenName(location.pathname, navItems);
  const navNameShown = navScreenName(location.pathname, SidebarData(currentUser?.auth, currentRegistration?.role) || []); // 패널 배지에 그리는 이름은 화면 언어
  const [headingName, setHeadingName] = useState("");
  useEffect(() => {
    setHeadingName("");
    if (navName) return;
    // 본문이 그려진 뒤에 제목을 읽는다. 필터를 누르면 다시 읽어 배지가 낡지 않게 한다(#963).
    const read = () => {
      const root = document.getElementById("content");
      setHeadingName(root ? screenHeading(root, location.hash) : "");
    };
    let timer = window.setTimeout(read, 400);
    const onClick = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 400);
    };
    const content = document.getElementById("content");
    content?.addEventListener("click", onClick);
    return () => {
      window.clearTimeout(timer);
      content?.removeEventListener("click", onClick);
    };
  }, [location.pathname, location.hash, navName]);
  const screenName = navName || headingName;
  // 다른 화면의 Alter가 "그 화면에서 이어 하세요"라며 준 바로가기로 왔으면 원래 요청을 입력란에 채운다(#808).
  // 비어 있을 때만 채워, 쓰던 글을 덮지 않는다.
  useEffect(() => {
    const ask = takeCarriedAsk(location.pathname);
    if (ask) setDraft((prev) => (prev.trim() ? prev : ask));
  }, [location.pathname]);
  const [error, setError] = useState("");
  const [isWorking, setIsWorking] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [composerFocusNonce, setComposerFocusNonce] = useState(0);
  // 「AI 작업 요청」: 켠 채로 보내는 말 한 번은 서버가 요청문으로 바꾼다.
  const [aiTaskMode, setAiTaskMode] = useState<TAiTaskMode | null>(null);
  const planAiTask = useRef<TAiTaskMode | null>(null); // 계획 카드의 「AI 작업 요청」: 이번 한 번만 이 일로 보낸다(1b)
  const [steps, setSteps] = useState<TThinkingStep[]>([]); // 한 단계는 한 줄(thinkingSteps.foldStep)
  /** 답변 직후 잠깐 별 로고를 「답변」 상태로 보여 준다 */
  const [justAnswered, setJustAnswered] = useState(false);
  const [myUsage, setMyUsage] = useState<TMyAiUsage | null>(null);
  const [sourceAttachments, setSourceAttachments] = useState<
    TAlterAttachment[]
  >([]);
  const [attachUploading, setAttachUploading] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  /** 말풍선에 남은 object URL — 대화 초기화/언마운트 시 해제 */
  const messagePreviewUrlsRef = useRef<string[]>([]);
  // 양식에 넣은 응답 초안: 넣은 칸 수와 되돌리기(카드가 한 줄로 접힌다, 시안 E3)
  /** undo가 false를 주면 그 뒤로 고쳐 되돌리지 못한 것이다 */
  const [draftDone, setDraftDone] = useState<Record<string, TDraftDone>>({});
  const [appliedDraftIds, setAppliedDraftIds] = useState<Set<string>>(
    new Set()
  );
  const [planText, setPlanText] = useState<string | null>(null); // 스킬 칩으로 보낸 말: 답으로 계획 카드를 띄우고 「진행」을 기다린다(시안 「스킬 계획」)
  const [showPrep, setShowPrep] = useState(() => {
    const first = suggested[0] || "agent";
    return showsPrepDock(first);
  });
  /** 데이터 확대 — 패널 세션 동안만 유지 (localStorage 없음) */
  const [dataExpand, setDataExpand] = useState(false);

  const [evalTargetLabels, setEvalTargetLabels] = useState<string[]>([]);
  const [evalContextLabels, setEvalContextLabels] = useState<string[]>([]);
  // 기본: 자기평가·기존 멘토평가를 종합해 멘토평가를 덮어쓰는 흐름
  const [evalFillEmptyOnly, setEvalFillEmptyOnly] = useState(false);
  const [gradeFillEmptyOnly, setGradeFillEmptyOnly] = useState(false);
  const [gradeScope, setGradeScope] = useState<"empty" | "all">("empty");
  const [gradeSelectedRowIds, setGradeSelectedRowIds] = useState<string[]>([]);
  const [searchSeasonScope, setSearchSeasonScope] =
    useState<TSearchSeasonScope>("current");
  const [evalScope, setEvalScope] = useState<"empty" | "all">("all");
  const [evalSelectedStudentIds, setEvalSelectedStudentIds] = useState<
    string[]
  >([]);

  const [archiveTargetLabels, setArchiveTargetLabels] = useState<string[]>([]);
  const [archiveContextLabels, setArchiveContextLabels] = useState<string[]>(
    []
  );
  // 기본은 선택 학생 전체에 작성(덮어쓰기 가능). 빈 칸만은 옵션.
  const [archiveFillEmptyOnly, setArchiveFillEmptyOnly] = useState(false);
  const [archiveScope, setArchiveScope] = useState<"empty" | "all">("all");
  const [archiveWriteMode, setArchiveWriteMode] = useState<
    "perStudent" | "sameText"
  >("perStudent");
  const [archiveSelectedStudentIds, setArchiveSelectedStudentIds] = useState<
    string[]
  >([]);

  const [docWriteMode, setDocWriteMode] = useState<"create" | "refine">("create");
  // 쓰는 방식은 이 값 하나: 넣지 않은 문서 초안이 새로 오면 「다듬기」로 바꾸고, 사람이 바꾸면 그대로 따른다(#2551: 카드는 「새로 작성」, 보낸 것은 다듬기였다).
  const pendingDocDraftId = documentDraftBase(messages, appliedDraftIds)?.id || ""; useEffect(() => { if (pendingDocDraftId) setDocWriteMode("refine"); }, [pendingDocDraftId]);
  const [docType, setDocType] = useState("general");
  const deckPrep = useDeckPrep(showPrep && selectedSkill === "deck-draft");
  const sheetPrep = useSheetPrep();
  const sitePrep = useSitePrep();
  const docLook = useLookPrep();
  const sourcePreps = { "deck-draft": deckPrep, "sheet-draft": sheetPrep, "site-draft": sitePrep };
  const pageSkill = skillOfPage(pageContext);
  /** 「문서」로 고칠 글: 아직 넣지 않은 초안이나 편집기의 글 */
  const documentNow = () => (docWriteMode === "refine" ? documentDraftBase(messages, appliedDraftIds) : null) || pageContext?.getDocument?.() || { title: "", content: "" };

  const [formResponseWriteMode, setFormResponseWriteMode] = useState<
    "create" | "refine"
  >("create");
  const [formResponseFillEmptyOnly, setFormResponseFillEmptyOnly] =
    useState(false);
  const [formResponseTargetFieldIds, setFormResponseTargetFieldIds] = useState<
    string[]
  >([]);

  const [activityWriteMode, setActivityWriteMode] = useState<
    "create" | "refine"
  >("create");
  const [activityFormType, setActivityFormType] = useState("general");

  const [formWriteMode, setFormWriteMode] = useState<"create" | "refine">(
    "create"
  );

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversationTitle, setConversationTitle] = useState("새 대화");
  const picksRef = useRef(conversationPicks());
  // 진행 중 턴과 화면의 대화를 떼어 놓는다. 턴이 도는 동안에도 다른 대화를 열어 볼 수 있다(alterUi/runView).
  const runViewRef = useRef(createRunView<ChatMessage, TThinkingStep, TAlterSkillId>());
  /** 턴이 도는 대화를 떠나 다른 대화를 보고 있으면 그 턴의 대화 id·제목. 붙어 있으면 null */
  const [detachedRun, setDetachedRun] = useState<{ conversationId: string | null; title: string } | null>(null);
  /** 화면이 보고 있는 대화에서 턴이 도는지(진행 단계·중단 버튼). 새 작업 막음은 isWorking이 맡는다. */
  const viewWorking = isWorking && !detachedRun;
  /** 지금 턴이 도는 대화 id(목록의 진행 중 표시·삭제 막기). 새 대화의 첫 턴은 서버가 id를 알려 줄 때까지 null */
  const runningConversationId = !isWorking ? null : detachedRun ? detachedRun.conversationId : conversationId;
  const [conversations, setConversations] = useState<TAlterConversation[]>([]);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historySkillFilter, setHistorySkillFilter] = useState<
    "all" | TAlterSkillId
  >("all");
  // 대화 목록 검색(#746). 입력은 바로 보이고, 서버 검색은 잠깐 멈췄을 때 한 번 한다.
  const [historyQuery, setHistoryQuery] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const historySearchRef = useRef("");
  const historyRequestRef = useRef(0);
  const [historySelectMode, setHistorySelectMode] = useState(false);
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<Set<string>>(
    () => new Set()
  );
  const [historyDeleting, setHistoryDeleting] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const renameCancelledRef = useRef(false);
  const [prepCollapsed, setPrepCollapsed] = useState(() =>
    shouldDefaultCollapsePrep(suggested[0] || "agent")
  );
  const abortRef = useRef<AbortController | null>(null);
  const cancelledByUserRef = useRef(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const skipSmoothScrollRef = useRef(false);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  useEffect(() => {
    const runView = runViewRef.current;
    return () => {
      sourceAttachments.forEach((a) => {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      });
      messagePreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      messagePreviewUrlsRef.current = [];
      runView.end()?.previewUrls.forEach((url) => URL.revokeObjectURL(url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- unmount cleanup only
  }, []);

  useEffect(() => {
    if (!attachMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        attachMenuRef.current &&
        !attachMenuRef.current.contains(e.target as Node)
      ) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [attachMenuOpen]);

  const {
    skillSettingsLoading,
    expandedGuidelineId,
    setExpandedGuidelineId,
    syllabusGuidelineItems,
    syllabusSelectedGuidelineIds,
    setSyllabusSelectedGuidelineIds,
    evalGuidelineItems,
    evalSelectedGuidelineIds,
    setEvalSelectedGuidelineIds,
    archiveGuidelineItems,
    archiveSelectedGuidelineIds,
    setArchiveSelectedGuidelineIds,
    docGuidelineItems,
    docSelectedGuidelineIds,
    setDocSelectedGuidelineIds,
    docReviewGuidelineItems,
    docReviewSelectedGuidelineIds,
    setDocReviewSelectedGuidelineIds,
    docReviewLearningItems,
    docReviewSelectedLearningIds,
    setDocReviewSelectedLearningIds,
    formResponseGuidelineItems,
    formResponseSelectedGuidelineIds,
    setFormResponseSelectedGuidelineIds,
    activityGuidelineItems,
    activitySelectedGuidelineIds,
    setActivitySelectedGuidelineIds,
    formGuidelineItems,
    formSelectedGuidelineIds,
    setFormSelectedGuidelineIds,
  } = useAlterGuidelineLibrary({
    isOpen,
    seasonId: currentSeason?._id,
    selectedSkill,
  });

  const formEvaluation = pageContext?.formEvaluation || [];
  const teacherEditableFields = useMemo(
    () => formEvaluation.filter((f) => f?.label && f?.auth?.edit?.teacher),
    [formEvaluation]
  );
  const defaultTargetLabels = useMemo(
    () =>
      teacherEditableFields
        .filter((f) => f.type === "input")
        .map((f) => f.label),
    [teacherEditableFields]
  );
  const allEvalLabels = useMemo(
    () => formEvaluation.map((f) => f.label).filter(Boolean),
    [formEvaluation]
  );
  const formArchiveFields = pageContext?.formArchiveFields || [];
  const archiveInputFields = useMemo(
    () => formArchiveFields.filter((f) => f?.label && f.type === "input"),
    [formArchiveFields]
  );
  const archiveReferenceFields = useMemo(
    () =>
      formArchiveFields.filter(
        (f) =>
          f?.label &&
          (f.type === "input" ||
            f.type === "input-number" ||
            f.type === "select")
      ),
    [formArchiveFields]
  );
  const defaultArchiveTargetLabels = useMemo(
    () => archiveInputFields.map((f) => f.label),
    [archiveInputFields]
  );
  const defaultArchiveContextLabels = useMemo(
    () => archiveReferenceFields.map((f) => f.label),
    [archiveReferenceFields]
  );

  const schoolIdForAlter =
    currentSchool?._id ||
    currentSchool?.school ||
    (currentSeason as { school?: string } | undefined)?.school ||
    "";

  const revokeMessagePreviews = useCallback(() => {
    messagePreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    messagePreviewUrlsRef.current = [];
  }, []);

  const resetPrepDefaultsForPage = useCallback(() => {
    setEvalTargetLabels(defaultTargetLabels);
    setEvalContextLabels(allEvalLabels);
    setEvalFillEmptyOnly(false);
    setEvalScope("all");
    setEvalSelectedStudentIds([]);
    setArchiveTargetLabels(defaultArchiveTargetLabels);
    setArchiveContextLabels(defaultArchiveContextLabels);
    setArchiveFillEmptyOnly(false);
    setArchiveScope("all");
    setArchiveWriteMode("perStudent");
    setArchiveSelectedStudentIds([]);
    setArchiveSelectedGuidelineIds([]);
    setEvalSelectedGuidelineIds([]);
    setSyllabusSelectedGuidelineIds([]);
    const hasContent = !!(pageContext?.getDocument?.()?.content || "").trim();
    setDocWriteMode(hasContent ? "refine" : "create");
    setDocType("general");
    setDocSelectedGuidelineIds([]);
    setDocReviewSelectedGuidelineIds([]);
    setDocReviewSelectedLearningIds([]);
    const formSnap = pageContext?.getFormResponse?.();
    const hasFormTemplateOrBody = (formSnap?.fields || []).some((f) => {
      const tpl = String(f.template || "").trim();
      const cur =
        typeof f.currentValue === "string"
          ? f.currentValue.trim()
          : f.currentValue != null
            ? JSON.stringify(f.currentValue).trim()
            : "";
      if (String(f.type) === "docResponse") {
        return tpl.length >= 40 || cur.length >= 40;
      }
      return cur.length >= 1;
    });
    setFormResponseWriteMode(hasFormTemplateOrBody ? "refine" : "create");
    setFormResponseFillEmptyOnly(false);
    setFormResponseTargetFieldIds([]);
    setFormResponseSelectedGuidelineIds([]);
    setActivityWriteMode("create");
    setActivityFormType("general");
    setActivitySelectedGuidelineIds([]);
    const formSnapAdmin = pageContext?.getForm?.();
    const hasFormBlocks = (formSnapAdmin?.blocks || []).some((b) => {
      if (b?.type === "table") {
        return Array.isArray((b.data as { table?: unknown[] })?.table)
          ? ((b.data as { table?: unknown[] }).table || []).length > 0
          : false;
      }
      if (b?.type === "paragraph") {
        return !!String((b.data as { text?: string })?.text || "").trim();
      }
      return b?.type && b.type !== "paragraph";
    });
    setFormWriteMode(
      pageContext?.pageType === "form-editor" && hasFormBlocks
        ? "refine"
        : "create"
    );
    setFormSelectedGuidelineIds([]);
    setGradeFillEmptyOnly(false);
  }, [
    allEvalLabels,
    defaultArchiveContextLabels,
    defaultArchiveTargetLabels,
    defaultTargetLabels,
    pageContext,
  ]);

  const rememberActiveConversation = useCallback(
    (id: string | null) => {
      const userId = currentUser?._id;
      const schoolId = currentSchool?._id;
      if (!userId || !schoolId) return;
      writeActiveConversation(userId, schoolId, id);
      void fetch(`${alterApiBase()}/alter/conversations/active`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          school: schoolId,
          conversationId: id,
        }),
      }).catch(() => undefined);
    },
    [currentSchool?._id, currentUser?._id]
  );

  /**
   * 턴이 도는 대화를 떠난다. 턴은 이제 화면 대신 보관함에 쓰고, 화면은 다른 대화를 보여 줄 수 있다.
   * 새 작업은 턴이 끝날 때까지 여전히 막힌다(isWorking).
   */
  const leaveRunningConversation = useCallback(() => {
    if (!isWorking || runViewRef.current.isDetached()) return;
    runViewRef.current.detach({
      conversationId,
      title: conversationTitle,
      messages,
      steps,
      skill: selectedSkill,
      previewUrls: messagePreviewUrlsRef.current,
    });
    messagePreviewUrlsRef.current = []; // 다른 대화로 옮길 때 지우지 않게 보관함이 가져간다
    setDetachedRun({ conversationId, title: conversationTitle });
    setSteps([]);
  }, [isWorking, conversationId, conversationTitle, messages, steps, selectedSkill]);

  const startNewConversation = useCallback(
    (preferSkill?: TAlterSkillId) => {
      leaveRunningConversation();
      picksRef.current.take(); // 불러오던 지난 대화가 이 새 대화를 덮지 않게(#707)
      setConversationId(null);
      rememberActiveConversation(null);
      setConversationTitle("새 대화");
      revokeMessagePreviews();
      setMessages([]);
      setError("");
      setSteps([]);
      setAppliedDraftIds(new Set());
      setSourceAttachments((prev) => {
        prev.forEach((a) => {
          if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
        });
        return [];
      });
      setShowHistory(false);
      setExpandedGuidelineId(null);
      resetPrepDefaultsForPage();
      // onClick에 그대로 넘기면 이벤트가 들어오므로 스킬 id만 허용
      const next =
        preferSkill && preferSkill in SKILL_LABEL
          ? preferSkill
          : suggested[0] || "agent";
      setSelectedSkill(next);
      setPickedCustomSkill("");
      const prep = showsPrepDock(next);
      setShowPrep(prep);
      if (prep) setPrepCollapsed(shouldDefaultCollapsePrep(next));
    },
    [
      leaveRunningConversation,
      rememberActiveConversation,
      resetPrepDefaultsForPage,
      revokeMessagePreviews,
      suggested,
    ]
  );

  const lastSkillPageTypeRef = useRef<string | undefined>(undefined);

  // Prep 기본값 갱신. 추천 스킬은 pageType이 바뀔 때만 (label만 바뀌면 칩 유지).
  useEffect(() => {
    const pageType = pageContext?.pageType;
    const pageTypeChanged = lastSkillPageTypeRef.current !== pageType;
    lastSkillPageTypeRef.current = pageType;

    if (pageTypeChanged && !isWorking && messages.length === 0) {
      const next = suggested[0] || "agent";
      setSelectedSkill(next);
      setShowPrep(showsPrepDock(next));
    }
    resetPrepDefaultsForPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pageType/label 전환만 (대화 중 prep 유지)
  }, [pageContext?.pageType, pageContext?.label]);

  // 학기 등록을 늦게 읽어 학생으로 확인되면 에이전트 대화로 맞춘다(학생은 그 대화만 쓴다).
  useEffect(() => {
    if (!studentMode || selectedSkill === "agent") return;
    setSelectedSkill("agent");
    setShowPrep(false);
  }, [studentMode, selectedSkill]);

  // pageType이 바뀌면 이전 대화 맥락과 분리 (작업 중이 아닐 때)
  const prevPageTypeRef = useRef<string | undefined>(undefined);
  /** Alter가 초안을 채우려고 화면을 옮긴 뒤 이 시각까지는 대화를 이어 간다. */
  const keepConversationUntilRef = useRef(0);
  useEffect(() => {
    const pageType = pageContext?.pageType;
    if (!pageType) return;
    const prev = prevPageTypeRef.current;
    prevPageTypeRef.current = pageType;
    if (prev === undefined || prev === pageType) return;
    if (isWorking) return;
    if (Date.now() < keepConversationUntilRef.current) return;
    if (!conversationId && messages.length === 0) return;
    startNewConversation();
  }, [
    pageContext?.pageType,
    isWorking,
    conversationId,
    messages.length,
    startNewConversation,
  ]);

  useEffect(() => {
    setAlterWorking(isWorking);
  }, [isWorking, setAlterWorking]);

  useEffect(() => {
    if (!justAnswered) return;
    const t = window.setTimeout(
      () => setJustAnswered(false),
      ALTER_STAR_ANSWER_MS
    );
    return () => window.clearTimeout(t);
  }, [justAnswered]);

  // 전체 화면에서는 대화 목록이 늘 보이므로 들어올 때 불러온다.
  useEffect(() => {
    if (isOpen && isFullscreen) void loadConversations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isFullscreen]);

  useEffect(() => {
    if (!isOpen || !isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, isFullscreen, toggleFullscreen]);

  useEffect(() => {
    if (pageContext?.pageType !== "evaluation") return;
    if (evalTargetLabels.length === 0 && defaultTargetLabels.length > 0) {
      setEvalTargetLabels(defaultTargetLabels);
      setEvalContextLabels(allEvalLabels);
    }
  }, [
    pageContext?.pageType,
    defaultTargetLabels,
    allEvalLabels,
    evalTargetLabels.length,
  ]);

  useEffect(() => {
    if (pageContext?.pageType !== "archive") return;
    if (
      archiveTargetLabels.length === 0 &&
      defaultArchiveTargetLabels.length > 0
    ) {
      setArchiveTargetLabels(defaultArchiveTargetLabels);
    }
    if (
      archiveContextLabels.length === 0 &&
      defaultArchiveContextLabels.length > 0
    ) {
      setArchiveContextLabels(defaultArchiveContextLabels);
    }
  }, [
    pageContext?.pageType,
    defaultArchiveTargetLabels,
    defaultArchiveContextLabels,
    archiveTargetLabels.length,
    archiveContextLabels.length,
  ]);

  const refreshMyUsage = useCallback(() => {
    AIAPI.RMyAiUsage()
      .then((usage) => setMyUsage(usage))
      .catch(() => {
        /* 사용량 조회 실패는 Alter 사용을 막지 않음 */
      });
    // AIAPI 객체는 렌더마다 새로 만들어지므로 deps에서 제외
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    refreshMyUsage();
  }, [isOpen, refreshMyUsage]);

  const usageMeter = myUsage ? getUsageMeter(myUsage) : null;
  const usageLimitExceeded = !!usageMeter?.exceeded;

  useEffect(() => {
    const behavior = skipSmoothScrollRef.current ? "auto" : "smooth";
    skipSmoothScrollRef.current = false;
    endRef.current?.scrollIntoView({ behavior });
  }, [messages.length, steps.length, viewWorking, showPrep, planText != null]); // 카드가 새로 생겨도 따라 내려간다(#2527)

  const evalCandidateStudents = useMemo(() => {
    if (pageContext?.pageType !== "evaluation") return [];
    const rows = pageContext.getEvaluationRows?.() || [];
    const targets =
      evalTargetLabels.length > 0 ? evalTargetLabels : defaultTargetLabels;
    let filtered = rows.filter((r) => r.studentId);
    if (evalScope === "empty") {
      filtered = filtered.filter((r) =>
        targets.some((label) => isEmptyEval(r.evaluation?.[label]))
      );
    }
    return filtered.map((r) => ({
      studentId: r.studentId,
      studentName: r.studentName || "",
      studentGrade: r.studentGrade || "",
    }));
  }, [
    pageContext,
    evalTargetLabels,
    defaultTargetLabels,
    evalScope,
  ]);

  const archiveCandidateStudents = useMemo(() => {
    if (pageContext?.pageType !== "archive") return [];
    const rows = pageContext.getArchiveRows?.() || [];
    const targets =
      archiveTargetLabels.length > 0
        ? archiveTargetLabels
        : defaultArchiveTargetLabels;
    let filtered = rows.filter((r) => r.studentId);
    if (archiveScope === "empty") {
      filtered = filtered.filter((r) =>
        targets.some((label) => isEmptyEval(r.values?.[label]))
      );
    }
    return filtered.map((r) => ({
      studentId: r.studentId,
      studentName: r.studentName || "",
      studentGrade: r.studentGrade || "",
    }));
  }, [
    pageContext,
    archiveTargetLabels,
    defaultArchiveTargetLabels,
    archiveScope,
  ]);

  const evalCandidateKey = evalCandidateStudents
    .map((s) => s.studentId)
    .join("\0");
  const archiveCandidateKey = archiveCandidateStudents
    .map((s) => s.studentId)
    .join("\0");

  // 범위·작성 항목이 바뀌면 후보가 달라지므로 기본 묶음으로 다시 고른다
  useEffect(() => {
    if (pageContext?.pageType !== "evaluation") {
      setEvalSelectedStudentIds([]);
      return;
    }
    const ids = evalCandidateKey ? evalCandidateKey.split("\0") : [];
    setEvalSelectedStudentIds((prev) => {
      const valid = prev.filter((id) => ids.includes(id));
      if (valid.length > 0) {
        return valid.slice(0, EVAL_DRAFT_MAX);
      }
      return ids.slice(0, Math.min(EVAL_DRAFT_DEFAULT_BATCH, EVAL_DRAFT_MAX));
    });
  }, [pageContext?.pageType, evalCandidateKey]);

  useEffect(() => {
    if (pageContext?.pageType !== "archive") {
      setArchiveSelectedStudentIds([]);
      return;
    }
    const ids = archiveCandidateKey ? archiveCandidateKey.split("\0") : [];
    setArchiveSelectedStudentIds((prev) => {
      const valid = prev.filter((id) => ids.includes(id));
      if (valid.length > 0) {
        return valid.slice(0, EVAL_DRAFT_MAX);
      }
      return ids.slice(0, Math.min(EVAL_DRAFT_DEFAULT_BATCH, EVAL_DRAFT_MAX));
    });
  }, [pageContext?.pageType, archiveCandidateKey]);

  const evalSelectedIds = useMemo(() => {
    const allowed = new Set(evalCandidateStudents.map((s) => s.studentId));
    return evalSelectedStudentIds
      .filter((id) => allowed.has(id))
      .slice(0, EVAL_DRAFT_MAX);
  }, [evalSelectedStudentIds, evalCandidateStudents]);

  const archiveSelectedIds = useMemo(() => {
    const allowed = new Set(archiveCandidateStudents.map((s) => s.studentId));
    return archiveSelectedStudentIds
      .filter((id) => allowed.has(id))
      .slice(0, EVAL_DRAFT_MAX);
  }, [archiveSelectedStudentIds, archiveCandidateStudents]);

  const gradeCandidateStudents = useMemo(() => {
    if (pageContext?.pageType !== "assessment-grade") return [];
    let rows = (pageContext.getAssessmentGradeRows?.() || []).filter(
      (r) => r.rowId && !r.finalized
    );
    if (gradeScope === "empty") {
      rows = rows.filter((r) => r.empty);
    }
    return rows.map((r) => ({
      studentId: r.rowId,
      studentName: r.respondentName || "응답",
      studentGrade: "",
      caption: r.respondentId || "",
    }));
  }, [pageContext, gradeScope]);

  const gradeCandidateKey = gradeCandidateStudents
    .map((s) => s.studentId)
    .join("\0");

  useEffect(() => {
    if (pageContext?.pageType !== "assessment-grade") {
      setGradeSelectedRowIds([]);
      return;
    }
    const ids = gradeCandidateKey ? gradeCandidateKey.split("\0") : [];
    setGradeSelectedRowIds((prev) => {
      const valid = prev.filter((id) => ids.includes(id));
      if (valid.length > 0) {
        return valid.slice(0, EVAL_DRAFT_MAX);
      }
      return ids.slice(0, Math.min(EVAL_DRAFT_DEFAULT_BATCH, EVAL_DRAFT_MAX));
    });
  }, [pageContext?.pageType, gradeCandidateKey]);

  const gradeSelectedIds = useMemo(() => {
    const allowed = new Set(gradeCandidateStudents.map((s) => s.studentId));
    return gradeSelectedRowIds
      .filter((id) => allowed.has(id))
      .slice(0, EVAL_DRAFT_MAX);
  }, [gradeSelectedRowIds, gradeCandidateStudents]);

  // 활동 편집 화면이면 지금 양식(문항·설정)을 함께 보낸다. 채팅에서 부른 활동 초안이 이것을 바탕으로 고친다(#765).
  const activityEditorContext = () => {
    if (pageContext?.pageType !== "activity" || !pageContext?.getActivity) return {};
    return {
      formId: pageContext?.formId || "",
      boardId: pageContext?.boardId || "",
      boardName: pageContext?.boardName || "",
      activityEditor: pageContext.getActivity(),
    };
  };

  /**
   * 응답 화면이 가진 양식 칸·지금 응답. 응답 초안 칩과 에이전트 턴이 같은 값을 보낸다.
   * 에이전트 턴에 이 값이 없어 서버의 응답 초안이 "작성할 응답 필드가 없습니다."로 끝났다(#829 #830).
   */
  const pastResponses = usePastResponses(showPrep && selectedSkill === "form-response-draft" ? pageContext?.formId || "" : "");
  const formResponseFields = () => {
    const current = pageContext?.getFormResponse?.() || {
      formId: "",
      formTitle: "",
      fields: [],
      responses: {},
      userCandidates: [],
    };
    const writable = (current.fields || []).filter((f) =>
      FORM_RESPONSE_WRITABLE_TYPES.has(String(f.type))
    );
    const targets =
      formResponseTargetFieldIds.length > 0
        ? formResponseTargetFieldIds
        : writable.map((f) => f.fieldId);
    return {
      pageType: "form-response",
      label: pageContext?.label || "",
      boardId: pageContext?.boardId || "",
      boardName: pageContext?.boardName || current.boardName || "",
      formId: current.formId,
      formTitle: current.formTitle,
      writeMode: formResponseWriteMode,
      fillEmptyOnly: formResponseFillEmptyOnly,
      ...pastResponsesContext(pastResponses),
      targetFieldIds: targets,
      guidelineItemIds: formResponseSelectedGuidelineIds,
      fields: (current.fields || []).map((f) => ({
        fieldId: f.fieldId,
        label: f.label,
        type: f.type,
        options: f.options,
        template: f.template,
        validation: f.validation,
        people: f.people,
      })),
      currentResponses: current.responses || {},
      userCandidates: current.userCandidates || [],
    };
  };

  // 화면 문맥을 등록하지 않은 화면(학교 관리·강의실 현황 등)은 보이는 글자를 읽어 보낸다(#806 #812).
  // 등록한 데이터가 0건인 목록도 표 머리글·탭을 읽게 화면 글자를 덧붙인다(#1025). screen은 등록 없는 화면의 제목용.
  const screenRead = (popup: unknown) => {
    const registered = pageContext?.getChatSnapshot?.({ dataExpand }) || null;
    const read = popup || (registered?.items?.length ?? 0) > 0 ? null : readScreenSnapshot();
    return { screen: pageContext ? null : read, base: withScreenText(registered, read) };
  };
  /** 보낼 때 읽은 본문 제목으로 배지를 맞춘다(#963). 메뉴 이름이 있는 화면은 그대로 둔다. */
  const refreshHeading = (label?: string) => {
    if (navName || !label || label === headingName) return;
    setHeadingName(label);
  };

  const buildContext = (skill: TAlterSkillId) => {
    if (skill === "agent" || isSchoolWorkChip(skill)) {
      // 챗봇을 에이전트로 합치면서 화면 데이터도 보낸다. 에이전트는 필요할 때 get_current_screen으로 읽는다.
      // 평가 채점 화면이면 응답 id·학생 이름도 보내 "엄다은 학생 채점"을 채점 스킬로 이을 수 있게 한다.
      const grading =
        pageContext?.pageType === "assessment-grade"
          ? gradingContextForAgent(
              pageContext.getAssessmentGradeContext?.(),
              pageContext.getAssessmentGradeRows?.()
            )
          : null;
      // 열린 팝업(학기·사용자 자세히)이 있으면 그 글자를 먼저 읽는다(#965).
      const popup = readOpenPopupSnapshot();
      const { screen, base } = screenRead(popup);
      refreshHeading(screen?.label);
      const baseLabel = pageContext?.label || navName || screen?.label || screenName || "";
      return {
        ...(pageSkill ? sourcePreps[pageSkill].context(pageContext) : {}), // 발표·시트·홈페이지 화면이면 에이전트도 그 초안을 만든다
        ...(pageContext?.applyDocumentDraft ? { openDoc: pageContext.getDocument?.(), docLook: "auto", docBase: styledBase(messages, pageContext.getDocument?.() || { title: "", content: "" })?.docBase } : {}),
        pageType: pageContext?.pageType || "general",
        // 본문 제목은 보낼 때 다시 읽은 것을 쓴다. 화면을 연 때 읽어 둔 제목은 필터를 바꾼 뒤 낡는다(#963).
        label: [baseLabel, popup?.label].filter(Boolean).join(" > "),
        classTitle: pageContext?.classTitle || "",
        chatSnapshot: withOpenPopup(base, popup?.snapshot || null),
        ...screenIds(pageContext), // 보드 문서·활동 탭에서도 지금 보드를 서버가 알게(#1261)
        ...(grading ? { grading, boardName: pageContext?.boardName || "" } : {}),
        ...activityEditorContext(),
        ...agentKeepsOut(pageContext),
        ...(pageContext?.pageType === "form-response" && pageContext?.getFormResponse
          ? formResponseFields()
          : {}),
      };
    }
    if (skill === "search") {
      return {
        pageType: pageContext?.pageType || "search",
        label: pageContext?.label || "",
        seasonScope: searchSeasonScope,
      };
    }
    if (skill === "evaluation-draft") {
      const targets =
        evalTargetLabels.length > 0 ? evalTargetLabels : defaultTargetLabels;
      return {
        pageType: pageContext?.pageType || "evaluation",
        label: pageContext?.label || "",
        syllabusId: pageContext?.syllabusId || "",
        classTitle: pageContext?.classTitle || "",
        formEvaluation: pageContext?.formEvaluation || [],
        targetLabels: targets,
        // 작성 대상 필드도 기존 내용이 있으면 참고로 보낼 수 있음
        contextLabels: evalContextLabels,
        fillEmptyOnly: evalFillEmptyOnly,
        studentIds: evalSelectedIds,
        guidelineItemIds: evalSelectedGuidelineIds,
        csv: pageContext?.getEvaluationCsv?.() || "",
      };
    }
    if (skill === "archive-draft") {
      const targets =
        archiveTargetLabels.length > 0
          ? archiveTargetLabels
          : defaultArchiveTargetLabels;
      const selected = new Set(archiveSelectedIds);
      const rows = (pageContext?.getArchiveRows?.() || []).filter((r) =>
        selected.has(r.studentId)
      );
      return {
        pageType: "archive",
        archiveLabel: pageContext?.archiveLabel || pageContext?.label || "",
        label: pageContext?.label || "",
        formArchive: pageContext?.formArchiveFields || [],
        targetLabels: targets,
        contextLabels:
          archiveContextLabels.length > 0
            ? archiveContextLabels
            : defaultArchiveContextLabels,
        fillEmptyOnly: archiveFillEmptyOnly,
        writeMode: archiveWriteMode,
        studentIds: archiveSelectedIds,
        guidelineItemIds: archiveSelectedGuidelineIds,
        rows,
      };
    }
    const attachmentText = sourceAttachments
      .filter((a) => a.kind === "text" && a.text)
      .map((a) => `### ${a.name}\n${a.text}`)
      .join("\n\n");
    const attachments = sourceAttachments
      .filter((a) => !a.uploading && (a.kind === "text" ? !!a.text : !!a.key))
      .map(({ kind, name, text, key, mimeType }) => ({
        kind,
        name,
        text,
        key,
        mimeType,
      }));
    if (skill === "document-draft") {
      const current = documentNow();
      return {
        pageType: "document",
        label: pageContext?.label || "",
        boardId: pageContext?.boardId || "",
        boardName: pageContext?.boardName || "",
        writeMode: docWriteMode,
        docType,
        guidelineItemIds: docSelectedGuidelineIds,
        currentTitle: current.title || "",
        currentContent: current.content || "",
        docLook: docLook.sent,
        ...(docWriteMode === "refine" ? styledBase(messages, current) : null),
        sourceText: attachmentText,
        attachments,
      };
    }
    if (isSourceSkill(skill)) return { ...sourcePreps[skill].context(pageContext), sourceText: attachmentText, attachments };
    if (skill === "document-review") {
      const reviewDoc =
        pageContext?.getReviewDocument?.() ||
        (() => {
          const doc = pageContext?.getDocument?.();
          return doc
            ? {
                title: doc.title || "",
                content: doc.content || "",
                fieldNames: [] as string[],
              }
            : { title: "", content: "", fieldNames: [] as string[] };
        })();
      return {
        pageType: pageContext?.pageType || "docs",
        label: pageContext?.label || "",
        boardId: pageContext?.boardId || "",
        boardName: pageContext?.boardName || "",
        guidelineItemIds: docReviewSelectedGuidelineIds,
        learningItemIds: docReviewSelectedLearningIds,
        documentTitle: reviewDoc.title || "",
        documentText: reviewDoc.content || "",
        fieldNames: reviewDoc.fieldNames || [],
        sourceText: attachmentText,
        attachments,
      };
    }
    if (skill === "form-response-draft") {
      return { ...formResponseFields(), sourceText: attachmentText, attachments };
    }
    if (skill === "activity-draft") {
      const current = pageContext?.getActivity?.() || {
        title: "",
        description: "",
        fields: [],
        settings: {},
        rubrics: [],
        access: undefined,
      };
      return {
        pageType: "activity",
        label: pageContext?.label || "",
        boardId: pageContext?.boardId || "",
        boardName: pageContext?.boardName || "",
        writeMode: activityWriteMode,
        formType: activityFormType,
        guidelineItemIds: activitySelectedGuidelineIds,
        currentTitle: current.title || "",
        currentDescription: current.description || "",
        currentFields: current.fields || [],
        currentSettings: current.settings || {},
        currentRubrics: current.rubrics || [],
        currentAccess: current.access || undefined,
        sourceText: attachmentText,
        attachments,
      };
    }
    if (skill === "form-draft") {
      const onEditor = pageContext?.pageType === "form-editor";
      const current = onEditor
        ? pageContext?.getForm?.() || {
            formId: "",
            title: "",
            formType: "timetable",
            blocks: [],
          }
        : { formId: "", title: "", formType: "timetable", blocks: [] };
      return {
        pageType: onEditor ? "form-editor" : pageContext?.pageType || "general",
        label: pageContext?.label || "",
        writeMode: onEditor ? formWriteMode : "create",
        formType: current.formType || "timetable",
        formId: onEditor ? current.formId || "" : "",
        guidelineItemIds: formSelectedGuidelineIds,
        currentTitle: onEditor ? current.title || "" : "",
        currentBlocks: onEditor ? current.blocks || [] : [],
        sourceText: attachmentText,
        attachments,
      };
    }
    if (skill === "assessment-grade") {
      const gradeCtx = pageContext?.getAssessmentGradeContext?.();
      const gradeRows = pageContext?.getAssessmentGradeRows?.() || [];
      const selected = new Set(gradeSelectedIds);
      const currentDrafts: Record<
        string,
        NonNullable<typeof gradeCtx>["currentDraft"]
      > = {};
      for (const row of gradeRows) {
        if (!selected.has(row.rowId)) continue;
        currentDrafts[row.rowId] = row.currentDraft;
      }
      return {
        pageType: "assessment-grade",
        label: pageContext?.label || "",
        boardName: pageContext?.boardName || gradeCtx?.boardName || "",
        fillEmptyOnly: gradeFillEmptyOnly,
        formId: gradeCtx?.formId || "",
        rowId: gradeSelectedIds[0] || gradeCtx?.rowId || "",
        rowIds: gradeSelectedIds,
        formTitle: gradeCtx?.formTitle || "",
        currentDrafts,
      };
    }
    if (skill === "syllabus-draft") {
      return {
        pageType: pageContext?.pageType || "syllabus-edit",
        label: pageContext?.label || "",
        subject: pageContext?.subject || [],
        classTitle: pageContext?.classTitle || "",
        currentInfo: pageContext?.getCurrentInfo?.() || {},
        priorItems: lastSyllabusItems(messages),
        formSyllabus: pageContext?.formSyllabus || currentSeason?.formSyllabus,
        guidelineItemIds: syllabusSelectedGuidelineIds,
        sourceText: attachmentText,
        attachments,
      };
    }
    const popup = readOpenPopupSnapshot();
    const { screen, base } = screenRead(popup);
    refreshHeading(screen?.label);
    const chatSnapshot = withOpenPopup(base, popup?.snapshot || null);
    return {
      pageType: pageContext?.pageType || "general",
      label: [pageContext?.label || screen?.label || "", popup?.label].filter(Boolean).join(" > "),
      // 에이전트가 "이 보드"·"이 활동"을 지금 연 화면으로 고르게 id를 함께 보낸다(권한은 서버가 다시 본다).
      ...screenIds(pageContext),
      subject: pageContext?.subject || [],
      classTitle: pageContext?.classTitle || "",
      currentInfo: pageContext?.getCurrentInfo?.() || {},
      formSyllabus: pageContext?.formSyllabus || currentSeason?.formSyllabus,
      chatSnapshot,
      dataExpand,
      ...activityEditorContext(),
      suggestedSkills: pageContext?.suggestedSkills?.length
        ? pageContext.suggestedSkills
        : ["chat"],
      sourceText: attachmentText,
      attachments,
    };
  };

  const loadConversations = async (opts?: { append?: boolean }) => {
    if (!schoolIdForAlter) return;
    const append = Boolean(opts?.append);
    const request = ++historyRequestRef.current;
    if (append) setHistoryLoadingMore(true);
    else setHistoryLoading(true);
    try {
      const params = new URLSearchParams({ school: schoolIdForAlter });
      if (historySearchRef.current) params.set("q", historySearchRef.current);
      if (append && conversations.length > 0) {
        const last = conversations[conversations.length - 1];
        const before = last.lastMessageAt || last.updatedAt;
        if (before) params.set("before", before);
        if (last._id) params.set("beforeId", last._id);
      }
      const res = await fetch(
        `${alterApiBase()}/alter/conversations?${params.toString()}`,
        { credentials: "include" }
      );
      if (!res.ok) throw new Error(i18n.t("alter:history.listFailed"));
      const data = await res.json();
      // 검색어를 바꾸는 사이 늦게 온 앞 답은 버린다.
      if (request !== historyRequestRef.current) return;
      const next = (data.conversations || []) as TAlterConversation[];
      setHistoryHasMore(Boolean(data.hasMore));
      setConversations((prev) => {
        if (!append) return next;
        const seen = new Set(prev.map((c) => c._id));
        return prev.concat(next.filter((c) => !seen.has(c._id)));
      });
    } catch (err: any) {
      setError(err.message || i18n.t("alter:history.listFailed"));
    } finally {
      if (append) setHistoryLoadingMore(false);
      else setHistoryLoading(false);
    }
  };

  /** toggle: 칩처럼 고른 칩을 다시 누르면 끈다. 카드의 스킬 단추는 「이 스킬로 한다」라 끄지 않는다(#2527: 고른 「문서」를 눌러 챗봇이 됐다). */
  const selectSkill = (skill: TAlterSkillId, toggle = true) => {
    if (isWorking || isRefining) return;
    setPickedCustomSkill(""); setPlanText(null); // 칩을 바꾸면 기다리던 계획 카드는 닫는다
    const next = toggle ? nextSkillOnChipClick(selectedSkill, skill) : unifySkill(skill);
    setSelectedSkill(next);
    setExpandedGuidelineId(null);
    const prep = showsPrepDock(next);
    setShowPrep(prep);
    if (prep) setPrepCollapsed(shouldDefaultCollapsePrep(next));
  };

  const canPickCustomSkill = canUseSchoolWorkChips(currentUser?.auth, currentRegistration?.role);
  const customSkillSeason = currentSeason?._id || "";

  /** 내 스킬 목록을 다시 읽는다. 설정에서 새로 만든 스킬도 고를 때 보이게 한다. */
  const refreshCustomSkills = async (isCancelled: () => boolean = () => false) => {
    if (!customSkillSeason) return;
    try {
      const data = await AlterSkillAPI.RAlterSkills({ query: { season: customSkillSeason } });
      if (isCancelled()) return;
      const rows = (data.skills || []).map(({ _id, name }) => ({ _id, name }));
      setCustomSkills(rows);
      setPickedCustomSkill((picked) => keepPickedSkill(picked, rows));
    } catch {
      // 스킬 목록을 못 읽어도 대화는 그대로 쓴다.
      if (!isCancelled()) setCustomSkills([]);
    }
  };

  // 에이전트가 아닌 스킬로 바뀌면 고른 내 스킬도 놓는다.
  useEffect(() => {
    if (selectedSkill !== "agent") setPickedCustomSkill("");
  }, [selectedSkill]);


  useEffect(() => {
    if (!isOpen || !canPickCustomSkill || !customSkillSeason) {
      setCustomSkills([]);
      setPickedCustomSkill("");
      return;
    }
    let cancelled = false;
    void refreshCustomSkills(() => cancelled);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, canPickCustomSkill, customSkillSeason]);

  /** 내 스킬을 고르면 에이전트로 보낸다. 빈 값을 고르면 해제만 한다. */
  const pickCustomSkill = (id: string) => {
    if (isWorking || isRefining) return;
    setPickedCustomSkill(id);
    if (!id) return;
    setSelectedSkill("agent");
    setShowPrep(false);
    setExpandedGuidelineId(null);
  };

  useEffect(() => {
    const next = historyQuery.trim();
    const timer = window.setTimeout(() => setHistorySearch(next), 300);
    return () => window.clearTimeout(timer);
  }, [historyQuery]);

  useEffect(() => {
    if (historySearchRef.current === historySearch) return;
    historySearchRef.current = historySearch;
    if (showHistory || isFullscreen) void loadConversations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historySearch]);

  const openHistoryList = () => {
    setShowHistory(true);
    setHistoryQuery("");
    setHistorySearch("");
    historySearchRef.current = "";
    setHistorySkillFilter("all");
    exitHistorySelectMode();
    void loadConversations();
  };

  /** 진행 중 턴의 대화로 돌아온다. 떠나 있는 동안 쌓인 말풍선·진행 단계를 화면에 되돌린다. */
  const returnToRunningConversation = () => {
    const back = runViewRef.current.reattach();
    setDetachedRun(null);
    if (!back) return;
    picksRef.current.take(); // 불러오던 다른 대화가 돌아온 화면을 덮지 않게
    revokeMessagePreviews();
    messagePreviewUrlsRef.current = back.previewUrls;
    setConversationId(back.conversationId);
    rememberActiveConversation(back.conversationId);
    setConversationTitle(back.title);
    skipSmoothScrollRef.current = true;
    setMessages(back.messages);
    setSteps(back.steps);
    setSelectedSkill(back.skill);
    setPickedCustomSkill("");
    setShowPrep(showsPrepDock(back.skill));
    setShowHistory(false);
    setError("");
  };

  /**
   * quiet: 패널을 열 때 지난 대화를 되살리는 경우. 못 열어도 오류를 띄우지 않고 새 대화로 둔다
   * (사용자가 한 일이 실패한 것이 아니다).
   * 돌려주는 값: 열었으면 "opened", 지워졌거나 내 것이 아니면 "missing", 그 밖의 실패는 "failed".
   */
  const openConversation = async (
    id: string,
    preset?: TAlterConversation,
    options: { quiet?: boolean } = {}
  ): Promise<ConversationOpenResult> => {
    if (isWorking) {
      if (!detachedRun && conversationId === id) {
        setShowHistory(false); // 이미 보고 있는 진행 중 대화. 다시 불러오면 진행 중 말풍선이 덮인다
        return "opened";
      }
      if (runViewRef.current.owns(id)) {
        returnToRunningConversation();
        return "opened";
      }
      leaveRunningConversation();
    }
    const ticket = picksRef.current.take();
    setHistoryLoading(true);
    setError("");
    let missing = false;
    try {
      const res = await fetch(
        `${alterApiBase()}/alter/conversations/${id}/messages`,
        { credentials: "include" }
      );
      if (!res.ok) {
        missing = res.status === 404;
        throw new Error(conversationOpenError(res.status));
      }
      const data = await res.json();
      if (!picksRef.current.isLatest(ticket)) return "superseded";
      const rows = (data.messages || []) as StoredAlterRow[];
      setConversationId(id);
      // 목록을 아직 받지 않았으면(언어를 바꿔 패널을 새로 그린 뒤) 응답에 실린 대화 정보로 제목을 채운다(#2724).
      const meta = preset || conversations.find((c) => c._id === id) || data.conversation;
      setConversationTitle(
        conversationListTitle(meta || {})
      );
      revokeMessagePreviews();
      skipSmoothScrollRef.current = true;
      setMessages(
        rows.map(storedRowToMessage)
      );
      setShowHistory(false);
      const restored = skillOnReopen(unifySkill(normalizeSkillId(meta?.lastSkill)));
      setSelectedSkill(restored);
      // 다른 대화로 옮기면 고른 내 스킬은 놓는다(그 대화에 이어 붙지 않게).
      setPickedCustomSkill("");
      const prep = showsPrepDock(restored);
      setShowPrep(prep);
      if (prep) setPrepCollapsed(shouldDefaultCollapsePrep(restored));
      rememberActiveConversation(id);
      return "opened";
    } catch (err: any) {
      if (!picksRef.current.isLatest(ticket)) return "superseded";
      if (!options.quiet) setError(err.message || i18n.t("alter:history.openFailed"));
      return missing ? "missing" : "failed";
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !pendingConversationId) return;
    const id = pendingConversationId;
    clearPendingConversation();
    void openConversation(id);
  }, [clearPendingConversation, isOpen, pendingConversationId]);

  const restoreStartedRef = useRef(false);
  useEffect(() => {
    if (pendingConversationId) {
      restoreStartedRef.current = true;
      return;
    }
    if (!isOpen || restoreStartedRef.current) return;
    const userId = currentUser?._id;
    const schoolId = currentSchool?._id;
    if (!userId || !schoolId) return;
    restoreStartedRef.current = true;
    const stored = readActiveConversation(userId, schoolId);
    const loadServerId = async () => {
      try {
        const res = await fetch(
          `${alterApiBase()}/alter/conversations/active?school=${encodeURIComponent(schoolId)}`,
          { credentials: "include" }
        );
        if (!res.ok) return null;
        const data = await res.json();
        return (data.conversation?._id as string | undefined) || null;
      } catch {
        return null;
      }
    };
    void (async () => {
      const pick = picksRef.current.latest(); // 그 사이 사람이 대화를 고르면 되살리지 않는다(#707)
      const id = stored
        ? chooseConversationToRestore(stored, null)
        : chooseConversationToRestore(null, await loadServerId());
      if (!id || picksRef.current.latest() !== pick) return;
      const first = await openConversation(id, undefined, { quiet: true });
      if (first === "opened" || first === "superseded" || !stored?.conversationId) return;
      const serverId = await loadServerId();
      const fallback =
        serverId && serverId !== id && picksRef.current.latest() === pick + 1
          ? await openConversation(serverId, undefined, { quiet: true })
          : null;
      // 지워진 대화를 열 때마다 다시 찾지 않도록, 새 대화로 기억해 둔다.
      if (shouldForgetStoredConversation(first, fallback)) {
        writeActiveConversation(userId, schoolId, null);
      }
    })();
    // 패널을 처음 열 때 한 번만 복원한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSchool?._id, currentUser?._id, isOpen, pendingConversationId]);

  const confirmSchedule = async (
    msgId: string,
    proposal: NonNullable<ChatMessage["scheduleProposal"]>
  ) => {
    setError("");
    try {
      const res = await fetch(`${alterApiBase()}/alter/schedules/confirm`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scheduleConfirmBody(currentSeason?._id, proposal)),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.code === "PROPOSAL_DONE") {
        // 다른 창에서 이미 처리했다. 카드를 처리된 모양으로 둔다.
        setMessages((prev) =>
          prev.map((msg) => (msg.id === msgId ? { ...msg, scheduleSaved: true } : msg))
        );
        return;
      }
      if (!res.ok) {
        throw new Error(alterErrorText(data, i18n.t("alter:panel.routineSaveFailed")));
      }
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === msgId ? { ...msg, scheduleSaved: true } : msg
        )
      );
    } catch (err: any) {
      setError(err.message || i18n.t("alter:panel.routineSaveFailed"));
    }
  };

  const dismissSchedule = (msgId: string, proposal?: TScheduleProposal | null) => {
    if (proposal?.id) {
      // 대화에 「취소함」을 남긴다. 실패해도 화면에서는 닫는다.
      void fetch(
        `${alterApiBase()}/alter/schedules/proposals/${encodeURIComponent(proposal.id)}/dismiss`,
        { method: "POST", credentials: "include" }
      ).catch(() => undefined);
    }
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === msgId ? { ...msg, scheduleDismissed: true } : msg
      )
    );
  };

  const clearHistorySelection = useCallback(() => {
    setSelectedHistoryIds(new Set());
  }, []);

  const exitHistorySelectMode = useCallback(() => {
    setHistorySelectMode(false);
    setSelectedHistoryIds(new Set());
  }, []);
  // 지우기 확인은 패널 안 확인창으로 묻는다. window.confirm은 브라우저가 막으면 말없이 false라 삭제가 안 됐다(#1343).
  const { ask: askConfirm, dialog: askDialog } = useAskConfirm();
  // 이 화면의 턴과 목록의 「진행 중」(서버 상태)을 함께 본다. 화면 턴만 보면 다른 탭의 진행 중 대화를 지웠다(#1343 21라운드).
  const conversationWorking = (id: string) => (!!id && runningConversationId === id) || conversations.some((c) => c._id === id && c.status === "working");
  const deleteConversation = async (id: string) => {
    if (conversationWorking(id)) return setError(i18n.t("alter:history.workingNoDelete")); // 까닭을 알리고 지우지 않는다(#1343)
    // 메뉴가 항목마다 같은 자리에 있어 한 번 잘못 누르면 대화가 사라졌다(#795). 지우기 전에 한 번 묻는다.
    const title = conversations.find((c) => c._id === id)?.title?.trim();
    const confirmed = await askConfirm(title ? i18n.t("alter:history.deleteNamed", { title: title.slice(0, 40) }) : i18n.t("alter:history.deleteThis"));
    if (!confirmed) return;
    try {
      const res = await fetch(`${alterApiBase()}/alter/conversations/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(alterErrorText(data, i18n.t("alter:history.deleteFailed")));
      }
      setConversations((prev) => prev.filter((c) => c._id !== id));
      setSelectedHistoryIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (renamingId === id) {
        setRenamingId(null);
        setRenameDraft("");
      }
      if (conversationId === id) startNewConversation();
    } catch (err: any) {
      setError(err.message || i18n.t("alter:history.deleteFailed"));
    }
  };

  const bulkDeleteConversations = async (ids: string[]) => {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (unique.length === 0) return;
    const blocked = unique.filter(conversationWorking);
    const targets = unique.filter((id) => !conversationWorking(id));
    if (targets.length === 0) {
      setError(i18n.t("alter:history.workingNoDelete"));
      return;
    }
    const confirmed = await askConfirm(targets.length === 1 ? i18n.t("alter:history.deleteThis") : i18n.t("alter:history.deleteMany", { n: targets.length }));
    if (!confirmed) return;

    setHistoryDeleting(true);
    setError("");
    try {
      const res = await fetch(
        `${alterApiBase()}/alter/conversations/bulk-delete`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: targets }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(alterErrorText(data, i18n.t("alter:history.deleteFailed")));
      }
      const deleted: string[] = Array.isArray(data.deleted) ? data.deleted : [];
      const skippedWorking = (
        Array.isArray(data.skipped) ? data.skipped : []
      ).filter((s: { reason?: string }) => s.reason === "working").length;
      setConversations((prev) =>
        prev.filter((c) => !deleted.includes(c._id))
      );
      clearHistorySelection();
      if (conversationId && deleted.includes(conversationId)) {
        startNewConversation();
      }
      if (renamingId && deleted.includes(renamingId)) {
        setRenamingId(null);
        setRenameDraft("");
      }
      if (blocked.length > 0 || skippedWorking > 0) {
        setError(i18n.t("alter:history.someWorking"));
      } else if (deleted.length === 0) {
        setError(i18n.t("alter:history.nothingToDelete"));
      }
    } catch (err: any) {
      setError(err.message || i18n.t("alter:history.deleteFailed"));
    } finally {
      setHistoryDeleting(false);
    }
  };

  const beginRenameConversation = (c: TAlterConversation) => {
    renameCancelledRef.current = false;
    setRenamingId(c._id);
    setRenameDraft(conversationListTitle(c));
    setError("");
  };

  const cancelRenameConversation = () => {
    renameCancelledRef.current = true;
    setRenamingId(null);
    setRenameDraft("");
  };

  const submitRenameConversation = async () => {
    if (renameCancelledRef.current) {
      renameCancelledRef.current = false;
      return;
    }
    const id = renamingId;
    const draft = renameDraft;
    if (!id) return;
    // Enter 후 blur로 이중 호출되지 않게 즉시 종료
    setRenamingId(null);
    setRenameDraft("");
    const next = draft.replace(/\s+/g, " ").trim();
    if (!next) return;
    const prev = conversations.find((c) => c._id === id);
    if (prev && conversationListTitle(prev) === next) return;
    try {
      const res = await fetch(`${alterApiBase()}/alter/conversations/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: next }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(alterErrorText(data, i18n.t("alter:history.renameFailed")));
      }
      const data = await res.json();
      const updated = data.conversation as TAlterConversation | undefined;
      setConversations((list) =>
        list.map((c) =>
          c._id === id
            ? {
                ...c,
                title: updated?.title || next,
                titleCustom: true,
              }
            : c
        )
      );
      if (conversationId === id) {
        setConversationTitle(updated?.title || next);
      }
    } catch (err: any) {
      setError(err.message || i18n.t("alter:history.renameFailed"));
    }
  };

  const parseSse = (
    response: Response,
    onStep: (m: string, item: TThinkingStep) => void,
    onActivity?: () => void,
    onConversation?: (conversationId: string) => void
  ) => readAlterSse(response, { onStep, onActivity, onConversation });

  const combinedSourceText = (typed = draft) => { // 계획 카드의 「진행」은 보낸 말(planText)을 넘긴다: 입력란은 이미 비었다
    const parts = [
      typed.trim(),
      ...sourceAttachments
        .filter((a) => a.kind === "text" && a.text)
        .map((a) => `[첨부: ${a.name}]\n${a.text}`),
    ].filter(Boolean);
    return parts.join("\n\n").trim();
  };

  const removeAttachment = (index: number) => {
    setSourceAttachments((prev) => {
      const target = prev[index];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const attachmentLabel = (a: TAlterAttachment) => {
    if (a.kind === "image") return a.name;
    const n = (a.text || "").length;
    return n > 0 ? i18n.t(n === 1 ? "alter:attach.charsOne" : "alter:attach.charsMany", { name: a.name, n: n.toLocaleString() }) : a.name;
  };

  // A request that is stopped before it is sent keeps what the user typed,
  // so the message is not lost with the error (#733).
  const blockSend = (message: string) => {
    setError(message);
    const typed = draft;
    if (!typed.trim()) return;
    window.setTimeout(() => setDraft((cur) => (cur.trim() ? cur : typed)), 0);
  };
  const runSkill = async (
    skill: TAlterSkillId,
    userText: string,
    opts: { resentAfterCut?: boolean; resumeCardId?: string; aiTask?: TAiTaskMode | null } = {}
  ): Promise<void> => {
    const taskMode = opts.aiTask !== undefined ? opts.aiTask : planAiTask.current || aiTaskMode;
    planAiTask.current = null;
    if (modeSkill(taskMode) && skill !== modeSkill(taskMode)) return runSkill(modeSkill(taskMode) as TAlterSkillId, userText, { ...opts, aiTask: taskMode }); // 맡긴 일의 화면 문맥을 싣는다
    if (!currentSeason?._id) {
      blockSend(i18n.t("alter:block.noSeason"));
      return;
    }
    const answerTo = taskMode ? null : aiTaskMessageForAnswer(messages, userText);
    // 채팅에 붙인 AI 작업 답은 입력 한도 없이 받는 길로 보낸다(긴 웹 문서).
    if (answerTo) return void (await takeAiTaskAnswer(answerTo, userText).catch((err) => blockSend(err?.message || i18n.t("alter:aiTask.answerImportFailed"))));
    const tooLong = messageLengthError(userText);
    if (tooLong) {
      blockSend(tooLong);
      return;
    }

    if (skill === "syllabus-draft") {
      if (pageContext?.pageType !== "syllabus-edit") {
        blockSend(i18n.t("alter:block.syllabusPage"));
        return;
      }
      if (!userText.trim() && sourceAttachments.length === 0) {
        blockSend(i18n.t("alter:send.needInput"));
        return;
      }
    }

    if (skill === "document-draft") {
      if (pageContext?.pageType !== "document") {
        blockSend(i18n.t("alter:block.documentPage"));
        return;
      }
      const current = pageContext?.getDocument?.() || {
        title: "",
        content: "",
      };
      if (
        docWriteMode === "create" &&
        !userText.trim() &&
        sourceAttachments.length === 0
      ) {
        blockSend(i18n.t("alter:send.needInput"));
        return;
      }
      if (
        docWriteMode === "refine" &&
        !(current.content || "").trim() &&
        !userText.trim() &&
        sourceAttachments.length === 0
      ) {
        blockSend(
          i18n.t("alter:block.noBodyToRefine")
        );
        return;
      }
    }

    if (isSourceSkill(skill)) {
      if (!sourcePut(pageContext, skill)) return blockSend(i18n.t(`alter:block.${({ "deck-draft": "deckPage", "sheet-draft": "sheetPage", "site-draft": "sitePage" } as const)[skill]}`));
      if (!userText.trim() && sourceAttachments.length === 0) return blockSend(i18n.t("alter:send.needInput"));
    }

    if (skill === "document-review") {
      const pageType = pageContext?.pageType;
      if (!reviewsDocument(pageType)) {
        blockSend(i18n.t("alter:block.reviewPage"));
        return;
      }
      const reviewDoc =
        pageContext?.getReviewDocument?.() ||
        pageContext?.getDocument?.() ||
        { title: "", content: "" };
      if (
        !(reviewDoc.content || "").trim() &&
        !pastesDocument(userText) &&
        sourceAttachments.length === 0
      ) {
        blockSend(
          pageType === "docs"
            ? i18n.t("alter:block.noDocToReview")
            : i18n.t("alter:block.noDocBody")
        );
        return;
      }
    }

    if (skill === "form-response-draft") {
      if (pageContext?.pageType !== "form-response") {
        blockSend(i18n.t("alter:block.responsePage"));
        return;
      }
      const current = pageContext?.getFormResponse?.();
      const writable = (current?.fields || []).filter((f) =>
        FORM_RESPONSE_WRITABLE_TYPES.has(String(f.type))
      );
      if (writable.length === 0) {
        blockSend(i18n.t("alter:prep.noResponseFields"));
        return;
      }
      const hasAttach = sourceAttachments.some((a) => !a.uploading);
      if (
        formResponseWriteMode === "create" &&
        !userText.trim() &&
        !hasAttach
      ) {
        blockSend(i18n.t("alter:send.needInput"));
        return;
      }
      const hasCurrent = writable.some((f) => {
        const v = current?.responses?.[f.fieldId];
        if (v == null) return false;
        if (typeof v === "string") return !!v.trim();
        if (Array.isArray(v)) return v.length > 0;
        if (typeof v === "object") return Object.keys(v as object).length > 0;
        return true;
      });
      const hasTpl = writable.some(
        (f) =>
          String(f.type) === "docResponse" &&
          !!String(f.template || "").trim()
      );
      if (
        formResponseWriteMode === "refine" &&
        !hasCurrent &&
        !hasTpl &&
        !userText.trim()
      ) {
        blockSend(
          i18n.t("alter:block.noResponseToRefine")
        );
        return;
      }
    }

    if (skill === "activity-draft") {
      if (pageContext?.pageType !== "activity") {
        blockSend(i18n.t("alter:block.activityPage"));
        return;
      }
      const current = pageContext?.getActivity?.() || {
        title: "",
        description: "",
        fields: [],
        settings: {},
        rubrics: [],
        access: undefined,
      };
      if (
        activityWriteMode === "create" &&
        !userText.trim() &&
        sourceAttachments.length === 0
      ) {
        blockSend(i18n.t("alter:send.needInput"));
        return;
      }
      if (
        activityWriteMode === "refine" &&
        !(current.title || "").trim() &&
        !(current.fields || []).length &&
        !userText.trim() &&
        sourceAttachments.length === 0
      ) {
        blockSend(
          i18n.t("alter:send.noFormToRefine")
        );
        return;
      }
    }

    if (skill === "form-draft") {
      const onEditor = pageContext?.pageType === "form-editor";
      const current = onEditor ? pageContext?.getForm?.() : null;
      const blocked = formDraftSendBlock({
        pageType: pageContext?.pageType,
        hasEditorApply: !!pageContext?.applyFormDraft,
        writeMode: formWriteMode,
        hasText: !!userText.trim(),
        hasAttachments: sourceAttachments.length > 0,
        hasBlocks: !!(current?.blocks || []).length,
      });
      if (blocked) {
        blockSend(blocked);
        return;
      }
    }

    if (skill === "assessment-grade") {
      if (pageContext?.pageType !== "assessment-grade") {
        blockSend(i18n.t("alter:block.gradePage"));
        return;
      }
      const gradeCtx = pageContext?.getAssessmentGradeContext?.();
      if (!gradeCtx?.formId) {
        blockSend(i18n.t("alter:block.openGradeForm"));
        return;
      }
      if (gradeSelectedIds.length === 0) {
        blockSend(i18n.t("alter:block.pickResponse"));
        return;
      }
      if (!(gradeCtx.fields || []).length) {
        blockSend(i18n.t("alter:block.noGradeItems"));
        return;
      }
    }

    if (skill === "evaluation-draft") {
      if (pageContext?.pageType !== "evaluation") {
        blockSend(i18n.t("alter:block.evalPage"));
        return;
      }
      const targets =
        evalTargetLabels.length > 0 ? evalTargetLabels : defaultTargetLabels;
      if (targets.length === 0) {
        blockSend(i18n.t("alter:block.pickEvalItems"));
        return;
      }
      if (evalCandidateStudents.length === 0) {
        blockSend(
          evalScope === "empty"
            ? i18n.t("alter:prep.noEmptyStudents")
            : i18n.t("alter:block.noStudents")
        );
        return;
      }
      if (evalSelectedIds.length === 0) {
        blockSend(i18n.t("alter:block.pickStudents"));
        return;
      }
    }

    if (skill === "archive-draft") {
      if (pageContext?.pageType !== "archive") {
        blockSend(i18n.t("alter:block.archivePage"));
        return;
      }
      const targets =
        archiveTargetLabels.length > 0
          ? archiveTargetLabels
          : defaultArchiveTargetLabels;
      if (targets.length === 0) {
        blockSend(i18n.t("alter:block.pickArchiveItems"));
        return;
      }
      if (archiveCandidateStudents.length === 0) {
        blockSend(
          archiveScope === "empty"
            ? i18n.t("alter:prep.noEmptyStudents")
            : i18n.t("alter:block.noStudents")
        );
        return;
      }
      if (archiveSelectedIds.length === 0) {
        blockSend(i18n.t("alter:block.pickStudents"));
        return;
      }
    }

    if (attachUploading || sourceAttachments.some((a) => a.uploading)) {
      blockSend(i18n.t("alter:block.uploading"));
      return;
    }

    const pendingAttachments = sourceAttachments.filter(
      (a) => !a.uploading && (a.kind === "text" ? !!a.text : !!a.key)
    );

    // 설정 카드에서 시작했으면 카드는 작업 중에만 숨기고, 끝나면 접힌 채 다시 보인다
    const fromSetupCard = showPrep && showsPrepDock(skill);
    // 카드 결과 뒤의 질문(chat)은 선택한 스킬과 카드를 그대로 둔다
    const followUpFromCard = showPrep && skill === "chat";
    const setup = fromSetupCard
      ? buildSetupPayload({
          skill,
          prepKind,
          parts: prepSummaryParts(),
          snapshot: setupSnapshot(),
        })
      : null;

    if ((isSourceSkill(skill) || skill === "agent") && !taskMode) putWhenReady();
    // 이 턴이 쓰는 화면 상태는 runView를 거친다. 사용자가 다른 대화를 열면 그 대화 대신 보관함에 쌓인다.
    const view = runViewRef.current;
    const onScreen = () => !view.isDetached();
    const showMessages = (update: (prev: ChatMessage[]) => ChatMessage[]) => view.messages(update, setMessages);
    const showSteps = (update: TThinkingStep[] | ((prev: TThinkingStep[]) => TThinkingStep[])) =>
      view.steps(typeof update === "function" ? update : () => update, setSteps);
    const showError = (message: string) => {
      if (onScreen()) setError(message);
    };
    let runConversationId: string | null = conversationId;
    const showConversation = (id: string) => {
      runConversationId = id;
      const onView = view.conversation(id, (cid) => {
        setConversationId(cid);
        rememberActiveConversation(cid);
      });
      if (!onView) setDetachedRun((d) => (d ? { ...d, conversationId: id } : d));
    };

    setIsWorking(true);
    showError("");
    showSteps(
      opts.resentAfterCut
        ? [{ text: i18n.t("alter:step.resent") }]
        : []
    );
    if (onScreen()) setJustAnswered(false);
    if (!followUpFromCard && onScreen()) {
      setSelectedSkill(skill);
      setShowPrep(fromSetupCard);
    }
    if (onScreen()) setShowHistory(false); // 다른 대화를 보는 중이면 목록을 닫지 않는다
    setAttachMenuOpen(false);

    const displayContent = userText.trim();
    // 머리 제목은 목록 제목과 같이 첫 요청으로 짓는다. 화면 이름은 요청 글이 없을 때만(#707 재검증: 머리만 화면 이름).
    const titleFallback =
      displayContent ||
      pendingAttachments.map((a) => a.name).join(", ") ||
      pageContext?.label?.trim() ||
      skillLabel(skill) ||
      i18n.t("alter:history.conversation");
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: displayContent,
      skill,
      createdAt: new Date().toISOString(),
      attachments: pendingAttachments.map(
        ({ kind, name, mimeType, previewUrl, key }) => ({
          kind,
          name,
          mimeType,
          previewUrl,
          key,
        })
      ),
      setup,
    };
    pendingAttachments.forEach((a) => {
      if (a.previewUrl) messagePreviewUrlsRef.current.push(a.previewUrl);
    });
    // 말풍선에 바로 올린 뒤 입력창 첨부는 비움 (URL은 말풍선용이므로 revoke 하지 않음)
    setSourceAttachments([]);

    const history = buildHistoryForSkill([...messages, userMsg], skill);

    showMessages((prev) => [...prev, userMsg]);
    if (!conversationId || conversationTitle === "새 대화") {
      // 서버 목록 제목(titleFromMessage)과 같게: 40자 넘으면 줄임표.
      const flat = titleFallback.replace(/\s+/g, " ").trim();
      if (onScreen()) setConversationTitle(flat.length > 40 ? `${flat.slice(0, 40)}…` : flat);
    }

    const abort = new AbortController();
    abortRef.current = abort;
    let timedOut = false;
    cancelledByUserRef.current = false;
    // 서버가 진행 이벤트를 계속 보내는 동안은 끊지 않는다 (무응답 시간 기준)
    // 응답 스킬+이미지/첨부는 비전·긴 기안문 생성이라 여유를 둔다
    const inactivityTimeoutMs =
      skill === "form-response-draft" && sourceAttachments.length > 0
        ? 150_000
        : skill === "search" ||
            skill === "agent" ||
            isSchoolWorkChip(skill) ||
            isDraftPrepSkill(skill)
          ? 90_000
          : 60_000;
    // 스트리밍 모드는 서버가 학기·권한 확인 뒤 바로 응답을 연다. 첫 응답이 30초 안에 없으면 끊는다.
    // 챗봇(chat)은 답을 다 만든 뒤 한 번에 오므로 무응답 기준만 쓴다.
    const firstResponseMs =
      skill === "chat" ? inactivityTimeoutMs : Math.min(FIRST_RESPONSE_TIMEOUT_MS, inactivityTimeoutMs);
    let activeTimeoutMs = firstResponseMs;
    let timeoutId = window.setTimeout(() => {
      timedOut = true;
      abort.abort();
    }, firstResponseMs);
    // SSE가 열리면 서버가 15초마다 연결 유지 줄을 보내므로 더 짧게 끊긴 연결을 알아챈다(#736).
    let silenceMs = inactivityTimeoutMs;
    let streamOpened = false;
    const resetInactivityTimeout = () => {
      window.clearTimeout(timeoutId);
      activeTimeoutMs = silenceMs;
      timeoutId = window.setTimeout(() => {
        timedOut = true;
        abort.abort();
      }, silenceMs);
    };
    let resendAfterCut = false;

    /** 서버가 정리한 setup으로 요약 카드를 맞춘다 (응답에 없으면 화면 값 유지) */
    const syncUserSetup = (response: { setup?: TAlterSetup | null }) => {
      if (!setup) return;
      const next = resolveServerSetup(response, setup);
      if (next === setup) return;
      showMessages((prev) =>
        prev.map((m) => (m.id === userMsg.id ? { ...m, setup: next } : m))
      );
    };
    const sentAiTask = taskMode;
    setAiTaskMode(null);
    // 본문이 없을 때만 첨부 라벨을 남겨 대화 목록/히스토리에 보이게 함
    const sentMessage =
      userText.trim() ||
      (pendingAttachments.length
        ? pendingAttachments.map((a) => `[첨부: ${a.name}]`).join(" ")
        : "");

    try {
      const sendTurn = () => fetch(`${alterApiBase()}/alter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        signal: abort.signal,
        body: JSON.stringify({
          season: currentSeason._id,
          // 남은 단계 이어 하기(#866): 서버가 이 카드에 저장된 단계로 턴을 만든다.
          ...(opts.resumeCardId ? { resume: { cardId: opts.resumeCardId } } : {}),
          skill,
          ...(sentAiTask ? { aiTask: sentAiTask } : {}),
          message: sentMessage,
          history: history.slice(0, -1),
          context: {
            ...buildContext(skill),
            attachments: pendingAttachments.map(
              ({ kind, name, text, key, mimeType }) => ({
                kind,
                name,
                text,
                key,
                mimeType,
              })
            ),
            sourceText: pendingAttachments
              .filter((a) => a.kind === "text" && a.text)
              .map((a) => `### ${a.name}\n${a.text}`)
              .join("\n\n"),
          },
          autoDetectSkill: false,
          conversationId,
          persist: true,
          ...customSkillRequestFields(skill, pickedCustomSkill),
          ...(setup ? { setup } : {}),
        }),
      });
      let response = await sendTurn();
      // 앞단이 본문 없이 502·503·504를 주면 재시작 중이라 턴이 시작되지 않은 것(#722). 길 수 있어(#902) 간격을 늘려 다시 보낸다.
      for (let attempt = 0; attempt < GATEWAY_RETRY_DELAYS_MS.length; attempt += 1) {
        if (!isGatewayRestart(response.status, response.headers.get("content-type"))) break;
        const delayMs = GATEWAY_RETRY_DELAYS_MS[attempt];
        const retryStep = gatewayRetryStep(attempt + 1, delayMs); // 첫 번째는 빈 글자(조용히)
        if (retryStep) showSteps((prev) => [...prev, { text: retryStep }]);
        // 기다리는 동안 첫 응답 시간 초과가 먼저 끊지 않게 멈췄다가, 다시 보낼 때 새로 건다.
        // 중단 버튼을 누르면 abort된 신호로 sendTurn이 AbortError를 던져 「생성을 중단했습니다」로 끝난다.
        window.clearTimeout(timeoutId);
        await new Promise((resolve) => window.setTimeout(resolve, delayMs));
        resetInactivityTimeout();
        response = await sendTurn();
      }

      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("text/event-stream")) {
        streamOpened = true;
        silenceMs = Math.min(inactivityTimeoutMs, SSE_SILENCE_MS);
      }
      resetInactivityTimeout();
      if (contentType.includes("text/event-stream")) {
        let thinking: TThinkingStep[] = [];
        const result = await parseSse(
          response,
          (_m, item) => {
            thinking = foldStep(thinking, item);
            showSteps((prev) => foldStep(prev, item));
          },
          resetInactivityTimeout,
          showConversation
        );
        if (result.conversationId) {
          showConversation(result.conversationId);
        }
        syncUserSetup(result);
        showMessages((prev) => closeReplaced([
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            ...(result.message ? { content: result.message } : noticeBubble(notice("generated"))),
            thinking: keptSteps(thinking), stepViews: thinking,
            skill: result.skill || skill,
            draft: result.draft,
            review: result.review || null,
            links: result.links,
            images: result.images,
            scheduleProposal: result.scheduleProposal,
            confirmation: result.confirmation || null,
            ask: askCardOf(result.ask), aiTask: aiTaskOf(result.aiTask),
            customSkill: customSkillLabel(result.customSkill),
            schoolContext: result.schoolContext === true, outcome: result.outcome || null,
            createdAt: new Date().toISOString(),
          },
        ]));
        if (!isOpenRef.current) setHasBackgroundResult(true);
        if (onScreen()) resumeAfterCard(result.plan); // 떠나 있으면 남은 단계는 「진행 중 작업」에서 잇는다
      } else {
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          if (data.conversationId) {
            showConversation(data.conversationId);
          }
          throw new Error(
            friendlyAlterError(
              { code: data.code, message: data.message, params: data.params },
              statusFailureText(response.status)
            )
          );
        }
        const data = await response.json();
        if (data.conversationId) {
          showConversation(data.conversationId);
        }
        syncUserSetup(data);
        showMessages((prev) => closeReplaced([
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: data.message || data.text || "",
            skill: data.skill || skill,
            draft: data.draft,
            review: data.review || null,
            links: data.links,
            images: data.images,
            scheduleProposal: data.scheduleProposal || null,
            confirmation: data.confirmation || null,
            ask: askCardOf(data.ask), aiTask: aiTaskOf(data.aiTask),
            customSkill: customSkillLabel(data.customSkill),
            schoolContext: data.schoolContext === true, outcome: data.outcome || null,
            createdAt: new Date().toISOString(),
          },
        ]));
        if (!isOpenRef.current) setHasBackgroundResult(true);
      }
      if (onScreen()) setJustAnswered(true);
      if (fromSetupCard) {
        if (onScreen()) setPrepCollapsed(true);
      } else if (isDraftPrepSkill(skill)) {
        if (onScreen()) setSelectedSkill("agent");
      }
      refreshMyUsage();
    } catch (err: any) {
      if (err.name === "AbortError" && !timedOut) {
        if (cancelledByUserRef.current) showError(i18n.t("alter:panel.stopped"));
        return;
      }
      if (err.message === "AI_USAGE_LIMIT_EXCEEDED") {
        refreshMyUsage();
      }
      // 연결만 끊겼으면 서버는 답을 끝내 저장한다. 실패로 보이기 전에 기록에서 기다려 본다
      // (2026-12-11 5차 측정: 서버는 답을 저장했는데 화면은 network error, 다시 보내 같은 일이 두 번 실행됨).
      const cutConversationId: string | null = err?.serverError ? null : err?.conversationId || null;
      const failedId = failedTurnConversationId(err); // 다시 시도가 새 대화를 또 만들지 않게(#746)
      if (failedId) showConversation(failedId);
      if (cutConversationId) {
        showConversation(cutConversationId);
        showSteps((prev) => [
          ...prev,
          { text: i18n.t("alter:step.cut") },
        ]);
        const recovered = await waitForTurnAnswer(
          async () => {
            const res = await fetch(
              `${alterApiBase()}/alter/conversations/${cutConversationId}/messages`,
              { credentials: "include" }
            );
            if (!res.ok) return null;
            const data = await res.json();
            return { messages: data.messages || [], status: data.status };
          },
          sentMessage,
          { shouldStop: () => cancelledByUserRef.current }
        );
        if (recovered.stopped) {
          showError(i18n.t("alter:panel.stopped"));
          return;
        }
        const next = cutTurnNext({
          recovered,
          // 에이전트·검색 턴도 저장은 확인 카드를 눌러야만 일어나므로(서버 defineTool 계약) 끊긴 턴을 다시 보내도
          // 같은 쓰기가 두 번 실행되지 않는다. #902: 배포 재시작으로 끊긴 첫 요청이 다시 시도하면 바로 성공했다.
          sideEffectFree: isDraftPrepSkill(skill) || skill === "agent" || skill === "search",
          alreadyResent: !!opts.resentAfterCut,
        });
        if (next === "resend") {
          resendAfterCut = true;
          showMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
          return;
        }
        if (recovered.row) {
          showMessages((prev) => [...prev, storedRowToMessage(recovered.row as unknown as StoredAlterRow)]);
          if (!isOpenRef.current) setHasBackgroundResult(true);
          if (isDraftPrepSkill(skill)) {
            if (onScreen()) setSelectedSkill("agent");
            if (onScreen()) setShowPrep(false);
          }
          refreshMyUsage();
          return;
        }
      }
      // 실패는 대화창 말풍선으로 남긴다. 위쪽 오류 줄은 스크롤에 가려 보이지 않았다.
      showMessages((prev) => [
        ...prev,
        {
          id: `f-${Date.now()}`,
          role: "assistant",
          content: describeSendFailure(err, {
            timedOut,
            timeoutMs: activeTimeoutMs,
            streamCut: streamOpened && (timedOut || !!cutConversationId),
          }),
          skill,
          createdAt: new Date().toISOString(),
          failure: { skill, text: userText, userMsgId: userMsg.id },
        },
      ]);
    } finally {
      window.clearTimeout(timeoutId);
      setIsWorking(false);
      abortRef.current = null;
      cancelledByUserRef.current = false;
      if (resendAfterCut) {
        // 떠나 있으면 보관함을 그대로 두어 다시 보낸 턴도 그 대화에 쌓이게 한다.
        window.setTimeout(() => void runSkill(skill, userText, { resentAfterCut: true }), 0);
      } else {
        finishRun(runConversationId);
      }
    }
  };

  /**
   * 턴이 끝났다. 목록의 「진행 중」 표시를 풀고, 다른 대화를 보는 중에 끝났으면 보관함을 정리한다.
   * 떠난 대화는 다시 열 때 서버에 저장된 기록으로 불러온다.
   */
  const finishRun = (runConversationId: string | null) => {
    const left = runViewRef.current.end();
    const failed = !!left?.messages[left.messages.length - 1]?.failure;
    if (runConversationId) {
      setConversations((prev) =>
        prev.map((c) =>
          c._id === runConversationId && c.status === "working"
            ? { ...c, status: failed ? "error" : "idle" }
            : c
        )
      );
    }
    if (!left) return;
    setDetachedRun(null);
    left.previewUrls.forEach((url) => URL.revokeObjectURL(url));
    if (failed) {
      setError(i18n.t("alter:panel.leftFailed", { title: left.title }));
    }
  };

  const cancelWorking = () => {
    cancelledByUserRef.current = true;
    abortRef.current?.abort();
  };

  /** 「답변 가져오기」: 받은 답(글·그림)을 서버가 읽어 초안 말풍선으로 남긴다. 실패는 카드가 문구로 보인다. */
  const takeAiTaskAnswer = aiTaskAnswerTaker(alterApiBase(), setMessages, setConversationId);

  /** 실패 말풍선의 「다시 시도」: 실패한 질문과 실패 말풍선을 지우고 같은 모드로 다시 보낸다. */
  const retryFailed = (msg: ChatMessage) => {
    if (!msg.failure || isWorking) return;
    const { skill: retrySkill, text, userMsgId } = msg.failure;
    setMessages((prev) => prev.filter((m) => m.id !== msg.id && m.id !== userMsgId));
    void runSkill(retrySkill, text);
  };

  /** 되묻기 선택지에 답하면 그 답을 사용자 메시지로 보내 같은 대화를 이어 간다. */
  const answerAsk = (text: string, asked?: ChatMessage) => {
    if (isWorking || !text.trim()) return;
    void runSkill(askingSkill(asked) || "agent", text.trim());
  };

  const startSuggested = () => {
    if (isWorking || isRefining || attachUploading || usageLimitExceeded) return;
    const askDraft = planText ?? draft; setPlanText(null); // 계획 카드의 「진행」이면 보낸 말로 한다
    // 작성·점검 모드여도 묻기만 한 말(#776)과 활동 복사 말(#1423: 초안이 원본 제목을 바꿈)은 대화로 보낸다.
    const typed = askDraft.trim();
    if (typed && sourceAttachments.length === 0 && (asksInsteadOfDrafting(typed) || (selectedSkill === "activity-draft" && copiesActivity(typed)))) {
      setDraft("");
      void runSkill("agent", typed);
      return;
    }
    if (selectedSkill === "search") {
      const text = askDraft.trim();
      if (!text) return;
      setDraft("");
      void runSkill("search", text);
      return;
    }
    if (
      selectedSkill === "evaluation-draft" ||
      (showPrep && pageContext?.pageType === "evaluation")
    ) {
      void runSkill(
        "evaluation-draft",
        askDraft.trim() || "평가 초안을 작성해 주세요."
      );
      return;
    }
    if (
      selectedSkill === "archive-draft" ||
      (showPrep && pageContext?.pageType === "archive")
    ) {
      void runSkill(
        "archive-draft",
        askDraft.trim() ||
          (archiveWriteMode === "sameText"
            ? "선택 학생에게 동일한 기록 문구 초안을 작성해 주세요."
            : "학생별 기록 초안을 작성해 주세요.")
      );
      return;
    }
    if (
      selectedSkill === "document-draft" ||
      (showPrep &&
        selectedSkill !== "document-review" &&
        pageContext?.pageType === "document")
    ) {
      const text = combinedSourceText(askDraft);
      void runSkill(
        "document-draft",
        text ||
          (docWriteMode === "refine"
            ? "현재 문서를 목적에 맞게 다듬어 주세요."
            : "문서 초안을 작성해 주세요.")
      );
      setDraft("");
      return;
    }
    if (isSourceSkill(selectedSkill)) {
      setDraft("");
      return void runSkill(selectedSkill, askDraft.trim());
    }
    if (
      selectedSkill === "document-review" ||
      (showPrep && pageContext?.pageType === "docs")
    ) {
      const text = askDraft.trim();
      void runSkill(
        "document-review",
        text || "선택한 지침에 맞게 문서를 점검해 주세요."
      );
      setDraft("");
      return;
    }
    if (
      selectedSkill === "form-response-draft" ||
      (showPrep && pageContext?.pageType === "form-response")
    ) {
      const text = combinedSourceText(askDraft);
      void runSkill(
        "form-response-draft",
        text ||
          (formResponseWriteMode === "refine"
            ? "양식 구조를 유지한 채 내용을 채워 주세요."
            : "양식 응답 초안을 작성해 주세요.")
      );
      setDraft("");
      return;
    }
    if (
      selectedSkill === "activity-draft" ||
      (showPrep && pageContext?.pageType === "activity")
    ) {
      const text = combinedSourceText(askDraft);
      void runSkill(
        "activity-draft",
        text ||
          (activityWriteMode === "refine"
            ? "현재 활동 양식을 목적에 맞게 다듬어 주세요."
            : "활동 양식 초안을 작성해 주세요.")
      );
      setDraft("");
      return;
    }
    if (
      selectedSkill === "form-draft" ||
      (showPrep && pageContext?.pageType === "form-editor")
    ) {
      const text = combinedSourceText(askDraft);
      void runSkill(
        "form-draft",
        // 「해당 부분만 수정」은 고칠 곳이 있어야 한다. 빈 입력을 뜻 없는 기본 문장으로 바꿔 보내면
        // 고칠 곳을 못 찾고 실패했다(#808). 비워 보내 formDraftSendBlock이 고칠 곳을 적어 달라고 한다.
        text ||
          (formWriteMode === "refine" ? "" : "양식 문서 초안을 작성해 주세요.")
      );
      setDraft("");
      return;
    }
    if (
      selectedSkill === "assessment-grade" ||
      (showPrep && pageContext?.pageType === "assessment-grade")
    ) {
      const text = askDraft.trim();
      void runSkill(
        "assessment-grade",
        text ||
          (gradeSelectedIds.length > 1
            ? "선택한 응답을 루브릭에 맞게 채점 초안을 작성해 주세요."
            : "이 응답을 루브릭에 맞게 채점 초안을 작성해 주세요.")
      );
      setDraft("");
      return;
    }
    if (selectedSkill === "syllabus-draft" || showPrep) {
      const text = combinedSourceText(askDraft);
      void runSkill(
        "syllabus-draft",
        text || "강의계획서 초안을 작성해 주세요."
      );
      setDraft("");
      return;
    }
    setShowPrep(false);
  };

  /** 설정 카드 결과 뒤에 이어 쓴 말(카드는 그대로): 문서와 시트, 발표는 스킬이 그 결과를 다시 고치고(#2527), 고칠 길이 없는 결과는 chat 질문. */
  const sendFollowUp = () => { const text = draft.trim(); setDraft(""); sheetPrep.stayHere(); deckPrep.look.leaveIt(); sitePrep.look.leaveIt(); docLook.leaveIt(); void runSkill(followUpSkill(prepKind), text); };

  const sendDraft = () => {
    const text = draft.trim();
    if (
      (!text && sourceAttachments.length === 0) ||
      isWorking ||
      isRefining ||
      attachUploading
    )
      return;
    setDraft("");
    void runSkill(
      resolveSendSkill({
        selectedSkill,
        pageType: pageContext?.pageType,
        text,
        hasSourceAttachments: sourceAttachments.length > 0,
        schoolWorkAllowed: canUseSchoolWorkChips(
          currentUser?.auth,
          currentRegistration?.role
        ),
      }),
      text
    );
  };

  const refineWriteMode = (() => {
    if (selectedSkill === "document-draft") return docWriteMode;
    if (selectedSkill === "form-response-draft") return formResponseWriteMode;
    if (selectedSkill === "activity-draft") return activityWriteMode;
    if (selectedSkill === "form-draft") return formWriteMode;
    if (selectedSkill === "archive-draft") return archiveWriteMode;
    return "";
  })();

  const refineDraftPrompt = async () => {
    if (
      !canActivateRefinePrompt({
        usageLimitExceeded,
        isWorking,
        isRefining,
        attachUploading,
      })
    ) {
      return;
    }
    if (!currentSeason?._id) {
      setError(i18n.t("alter:block.noSeason"));
      return;
    }
    setError("");
    setIsRefining(true);
    try {
      const res = await fetch(`${alterApiBase()}/alter/refine-prompt`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          season: currentSeason._id,
          skill: selectedSkill,
          message: draft.trim(),
          context: {
            pageType: pageContext?.pageType || "general",
            label: pageContext?.label || "",
            classTitle: pageContext?.classTitle || "",
            writeMode: refineWriteMode,
            currentTitle:
              pageContext?.getDocument?.()?.title ||
              pageContext?.getReviewDocument?.()?.title ||
              pageContext?.getFormResponse?.()?.formTitle ||
              pageContext?.getActivity?.()?.title ||
              pageContext?.getForm?.()?.title ||
              "",
            currentExcerpt: buildRefineContentExcerpt({
              skill: selectedSkill,
              document: pageContext?.getDocument?.() || null,
              reviewDocument: pageContext?.getReviewDocument?.() || null,
              formResponse: (() => {
                const snap = pageContext?.getFormResponse?.();
                if (!snap) return null;
                const writable = (snap.fields || []).filter((f) =>
                  FORM_RESPONSE_WRITABLE_TYPES.has(String(f.type))
                );
                return {
                  formTitle: snap.formTitle,
                  fields: snap.fields,
                  responses: snap.responses,
                  targetFieldIds:
                    formResponseTargetFieldIds.length > 0
                      ? formResponseTargetFieldIds
                      : writable.map((f) => f.fieldId),
                };
              })(),
              activity: pageContext?.getActivity?.() || null,
              form: pageContext?.getForm?.() || null,
              syllabusInfo: pageContext?.getCurrentInfo?.() || null,
              evaluationTargets:
                evalTargetLabels.length > 0
                  ? evalTargetLabels
                  : defaultTargetLabels,
              archiveTargets:
                archiveTargetLabels.length > 0
                  ? archiveTargetLabels
                  : defaultArchiveTargetLabels,
              grade: (() => {
                const grade = pageContext?.getAssessmentGradeContext?.();
                if (!grade) return null;
                return {
                  formTitle: grade.formTitle,
                  fields: grade.fields,
                  responses: grade.responses,
                };
              })(),
              chatSummary: pageContext?.getChatSnapshot?.()?.summary || "",
            }),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          friendlyAlterError(
            { code: data.code, message: data.message, params: data.params },
            i18n.t("alter:panel.refineFailed")
          )
        );
      }
      const prompt = String(data.prompt || "").trim();
      if (!prompt) {
        throw new Error(i18n.t("alter:panel.refineEmpty"));
      }
      setDraft(prompt);
      setComposerFocusNonce((n) => n + 1);
      refreshMyUsage();
    } catch (err: any) {
      setError(err.message || i18n.t("alter:panel.refineFailed"));
    } finally {
      setIsRefining(false);
    }
  };

  const guessAttachKind = (file: File): "image" | "file" => {
    const lower = file.name.toLowerCase();
    if (
      file.type.startsWith("image/") ||
      /\.(png|jpe?g|webp)$/i.test(lower)
    ) {
      return "image";
    }
    return "file";
  };

  const collectClipboardFiles = (dt: DataTransfer | null): File[] => {
    if (!dt) return [];
    const byKey = new Map<string, File>();
    const add = (file: File | null) => {
      if (!file) return;
      const key = `${file.name}|${file.size}|${file.type}|${file.lastModified}`;
      if (!byKey.has(key)) byKey.set(key, file);
    };
    if (dt.files?.length) {
      Array.from(dt.files).forEach(add);
    }
    if (dt.items?.length) {
      for (const item of Array.from(dt.items)) {
        if (item.kind === "file") add(item.getAsFile());
      }
    }
    return Array.from(byKey.values());
  };

  const handlePasteAttach = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (isWorking || attachUploading) return;
    const files = collectClipboardFiles(e.clipboardData).filter(
      isAcceptedAlterFile
    );
    if (files.length === 0) return; // 일반 텍스트 붙여넣기 유지
    e.preventDefault();
    void handleAttachFiles(files);
  };

  const handleAttachFiles = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    if (!currentSeason?._id) {
      setError(i18n.t("alter:attach.noSeason"));
      return;
    }
    const remaining = 3 - sourceAttachments.length;
    if (remaining <= 0) {
      setError(i18n.t("alter:attach.max"));
      if (imageInputRef.current) imageInputRef.current.value = "";
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const picked = Array.from(files as ArrayLike<File>).slice(0, remaining);
    setAttachMenuOpen(false);
    setAttachUploading(true);
    setError("");

    // 채팅처럼 입력창에 바로 미리보기 칩을 올린 뒤 업로드
    const placeholders: TAlterAttachment[] = picked.map((file) => {
      const isImage = guessAttachKind(file) === "image";
      return {
        kind: isImage ? "image" : "text",
        name: file.name,
        mimeType: file.type || undefined,
        previewUrl: isImage ? URL.createObjectURL(file) : undefined,
        uploading: true,
      };
    });
    setSourceAttachments((prev) => [...prev, ...placeholders].slice(0, 3));

    try {
      for (let i = 0; i < picked.length; i++) {
        const file = picked[i];
        const placeholder = placeholders[i];
        if (file.size > 10 * 1024 * 1024) {
          setError(i18n.t("alter:attach.tooBig", { name: file.name }));
          setSourceAttachments((prev) =>
            prev.filter((a) => {
              if (a === placeholder || (a.uploading && a.name === file.name && a.previewUrl === placeholder.previewUrl)) {
                if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
                return false;
              }
              return true;
            })
          );
          continue;
        }
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(
          `${alterApiBase()}/alter/attachment?season=${encodeURIComponent(
            currentSeason._id
          )}`,
          { method: "POST", credentials: "include", body: form }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(
            friendlyAlterError(
              { code: data.code, message: data.message, params: data.params },
              i18n.t("alter:attach.failed", { name: file.name })
            )
          );
          setSourceAttachments((prev) =>
            prev.filter((a) => {
              if (
                a.uploading &&
                a.name === file.name &&
                a.previewUrl === placeholder.previewUrl
              ) {
                if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
                return false;
              }
              return true;
            })
          );
          continue;
        }
        const att = data.attachment as TAlterAttachment | undefined;
        if (!att?.kind) {
          setSourceAttachments((prev) =>
            prev.filter((a) => {
              if (
                a.uploading &&
                a.name === file.name &&
                a.previewUrl === placeholder.previewUrl
              ) {
                if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
                return false;
              }
              return true;
            })
          );
          continue;
        }
        setSourceAttachments((prev) =>
          prev.map((a) =>
            a.uploading &&
            a.name === file.name &&
            a.previewUrl === placeholder.previewUrl
              ? {
                  kind: att.kind,
                  name: att.name || file.name,
                  text: att.text,
                  key: att.key,
                  mimeType: att.mimeType,
                  previewUrl: placeholder.previewUrl,
                  uploading: false,
                }
              : a
          )
        );
      }
    } catch {
      setError(i18n.t("alter:attach.uploadError"));
      setSourceAttachments((prev) =>
        prev.filter((a) => {
          if (a.uploading) {
            if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
            return false;
          }
          return true;
        })
      );
    } finally {
      setAttachUploading(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };


  // 카드를 누른 뒤 남은 단계가 있으면 카드 id로 다음 턴을 보낸다(#866).
  const resumeAfterCard = useConfirmationResume((label, cardId) => void runSkill("agent", label, { resumeCardId: cardId }));
  // 진행 중 작업 이어 하기(#877). 다른 대화의 작업이면 그 대화를 연 뒤 잇는다.
  const resumeTask = useTaskResume({ conversationId, isWorking, openConversation: (id) => openConversation(id), run: (label, cardId) => void runSkill("agent", label, { resumeCardId: cardId }) });
  const answerConfirmation = async (
    msgId: string,
    card: NonNullable<ChatMessage["confirmation"]>,
    action: "proceed" | "cancel" | "apply"
  ): Promise<boolean> => {
    // 진행은 초안을 만드는 동안 수십 초 걸린다. 버튼을 잠그고 카드에 진행 중임을 보인다.
    if (busyConfirmIds.has(card.id)) return false;
    let redeemed = false;
    setError("");
    setBusyConfirmIds((prev) => new Set(prev).add(card.id));
    setConfirmErrors((prev) => {
      const next = { ...prev };
      delete next[card.id];
      return next;
    });
    // 응답이 끝내 오지 않으면(서버가 다시 켜지는 동안 보낸 요청 등) 카드가 "진행 중"으로 멈춰 다시 누를 수도 없었다(#753).
    // 한도를 넘기면 요청을 끊고, 서버가 그 카드를 끝냈는지 대화 기록으로 확인한 뒤 결과를 보이거나 다시 누를 수 있게 푼다.
    const controller = new AbortController();
    const stallMs = confirmationStallMs(card, action);
    const stallTimer = window.setTimeout(() => controller.abort(), stallMs);
    try {
      const data = await redeemConfirmation(card.id, action, currentSeason?._id, controller.signal);
      redeemed = true;
      // 설정을 바꾼 카드면 열린 화면(일정 등)이 새 값을 다시 읽게 알린다.
      if (data.refresh) notifyAlterRefresh(data.refresh);
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== msgId) return msg;
          if (action === "cancel" || action === "apply") {
            return {
              ...msg,
              confirmation: {
                ...card,
                status: action === "cancel" ? "cancelled" : "consumed",
              },
            };
          }
          return {
            ...msg,
            content: data.message || msg.content, ...(data.message ? { contentSay: data.said } : {}),
            draft: data.draft || msg.draft,
            review: data.review || msg.review,
            images: data.images?.length ? data.images : msg.images,
            // 확인 카드로 저장한 것(만든 활동 등)을 바로 여는 링크.
            links: data.links?.length ? data.links : msg.links,
            // 저장했지만 다시 읽어 확인되지 않았으면 쓴 카드를 남겨 "확인 안 됨"과 다시 확인을 보인다(#879).
            confirmation: data.confirmation || (saveUnconfirmed(data.check) ? { ...card, status: "consumed", saveCheck: data.check } : null),
            skill: data.draft ? card.skillId || msg.skill : msg.skill,
          };
        })
      );
      if (action === "proceed") resumeAfterCard(data.plan);
    } catch (err: any) {
      const stalled = controller.signal.aborted;
      if ((err?.gateway || stalled || err?.spent) && action !== "cancel" && conversationId) {
        // 끊긴 요청은 몇 번만, 게이트웨이가 끊은 긴 작업은 서버가 끝낼 때까지 기다려 본다.
        const done = await waitForConfirmationResult(conversationId, card.id, confirmationWaitTries(card, Boolean(err?.gateway)));
        if (done) {
          // 응답은 끊겼어도 저장은 됐다. 열린 화면(보드 글 목록 등)도 새 값을 다시 읽게 한다.
          if (done.refresh) notifyAlterRefresh(done.refresh);
          await openConversation(conversationId, undefined, { quiet: true });
          return true;
        }
      }
      confirmErrorOriginals.current[card.id] = stalled ? "" : String(err?.original || "");
      setConfirmErrors((prev) => ({
        ...prev,
        [card.id]: stalled
          ? i18n.t("alter:card.stalled")
          : describeSendFailure(err, {}) || i18n.t("alter:card.failedRetry"),
      }));
    } finally {
      window.clearTimeout(stallTimer);
      setBusyConfirmIds((prev) => {
        const next = new Set(prev);
        next.delete(card.id);
        return next;
      });
    }
    return redeemed;
  };

  // 옮겨 간 화면이 초안을 받을 준비가 되면(새 활동 편집기·새 글 화면이 등록되면) 초안을 채운다.
  useEffect(() => {
    if (!pendingApply) return;
    if (!isPendingApplyFresh(pendingApply)) {
      setPendingApply(null);
      return;
    }
    if (!canApplyHere(pendingApply.kind, pageContext)) return;
    const { msgId, draft } = pendingApply;
    setPendingApply(null);
    void applyDraft(msgId, draft as TAlterDraftResult);
    // applyDraft는 매 렌더 새로 만들어지므로 화면 문맥이 바뀔 때만 본다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageContext, pendingApply]);

  // 옮겨 간 화면이 20초 안에 초안을 받지 못하면(권한이 없거나 화면이 열리지 않음) 알리고 그만둔다.
  useEffect(() => {
    if (!pendingApply) return;
    const timer = window.setTimeout(() => {
      setPendingApply((current) => {
        if (!current || current.msgId !== pendingApply.msgId) return current;
        setMessages((prev) => [
          ...prev,
          {
            id: `f-move-${Date.now()}`,
            role: "assistant",
            ...noticeBubble(notice("moveFailed", { board: current.boardName, dest: current.kind })),
            skill: "agent",
            createdAt: new Date().toISOString(),
          },
        ]);
        return null;
      });
    }, 20_000);
    return () => window.clearTimeout(timer);
  }, [pendingApply]);

  /** 이 답 바로 앞의 사용자 질문. 보드 이름을 찾는 데 쓴다. */
  // 카드 내용 중 답 본문에 아직 없는 것. 누르기 전에도, 취소·만료 뒤에도 같은 기준으로 보인다(#715).
  // 이 화면에서 넣을 수 없는 초안은 아래 "넣을 곳" 줄이 대신한다.
  const appliesHere = (msg: ChatMessage) =>
    !(draftDestinationKind(msg.draft) && !canApplyHere(draftDestinationKind(msg.draft)!, pageContext));
  const cardHostsApply = (msg: ChatMessage) => !!msg.draft && applyPolicyForDraft(msg.draft) != null;
  const cardApplyLabel = (msg: ChatMessage) =>
    msg.draft && isFormDraft(msg.draft)
      ? i18n.t("alter:apply.form")
      : msg.draft && isEvalDraft(msg.draft) && isEvalDraftPage(msg.draft, pageContext) && pageContext?.saveEvaluationRows
        ? i18n.t("alter:apply.putAndSave")
        : i18n.t("alter:apply.put");
  const applyFromCard = (msg: ChatMessage) => {
    if (msg.draft && isFormDraft(msg.draft)) {
      void applyDraft(msg.id, msg.draft);
      return;
    }
    // 카드 「넣기」는 동의를 받은 뒤 초안을 실제로 넣는다. 예전에는 동의만 기록하고 표는 비어 있었다
    // (#729: 세특 초안 「반영」을 눌러도 아무것도 저장되지 않음). 평가 초안은 채운 행을 저장까지 한다.
    const cardDraft = msg.draft;
    void (async () => {
      const ok = await answerConfirmation(msg.id, msg.confirmation!, "apply");
      if (ok && cardDraft) await applyDraft(msg.id, cardDraft, { save: true });
    })();
  };
  const undoDraft = (msgId: string) => {
    if (draftDone[msgId]?.undo?.() === false) return setError(i18n.t("alter:apply.sourceEdited"));
    setDraftDone((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
    setAppliedDraftIds((prev) => {
      const next = new Set(prev);
      next.delete(msgId);
      return next;
    });
  };
  /** 초안 카드 한 장이 맡을 일: 넣기(확인 카드)·버리기·고쳐 달라기·넣은 뒤 한 줄(시안 E). */
  const draftCardFor = (msg: ChatMessage): TDraftCardActions => {
    if (msg.role !== "assistant" || !msg.draft) return {};
    const revise = isWorking
      ? undefined
      : () => {
          setDraft("이 초안에서 고칠 점: ");
          setComposerFocusNonce((n) => n + 1);
        };
    const done = appliedDraftIds.has(msg.id) ? draftDone[msg.id] : undefined;
    if (done) {
      const text = done.text ? done.text : done.skipped ? i18n.t("alter:apply.formDoneKept", { n: done.count, kept: done.skipped }) : i18n.t(done.count === 1 ? "alter:apply.formDoneOne" : "alter:apply.formDoneMany", { n: done.count });
      return { revise, done: { text, onUndo: done.undo ? () => undoDraft(msg.id) : undefined } };
    }
    const card = msg.confirmation;
    if (!card || confirmationCardState(card) !== "apply" || !cardHostsApply(msg) || !appliesHere(msg)) return { revise };
    return {
      revise,
      primary: { label: cardApplyLabel(msg), onClick: () => applyFromCard(msg) },
      discard: () => void answerConfirmation(msg.id, card, "cancel"),
    };
  };
  const unshownCardSummary = (msg: { content?: string; confirmation?: { summary?: string; i18n?: { summary?: { key?: unknown; params?: unknown } } } | null }) => {
    const summary = msg.confirmation?.summary;
    if (!summary) return "";
    const parts = String(msg.content || "").includes(summary.split("\n")[0]) ? null : confirmSummary(summary, msg.confirmation?.i18n?.summary);
    return parts?.text ? <WithOriginal parts={parts} openWhole /> : "";
  };

  const requestBefore = (msgId: string) => {
    const index = messages.findIndex((m) => m.id === msgId);
    for (let i = index - 1; i >= 0; i -= 1) {
      if (messages[i].role === "user") return messages[i].content || "";
    }
    return "";
  };

  const loadBoardsForDraft = useCallback(async (): Promise<TBoardLike[]> => {
    if (!currentSchool?._id) return [];
    const { boards } = await BoardAPI.RBoards({
      query: { school: currentSchool._id, season: currentSeason?._id },
    });
    return (boards || []).map((board) => ({
      _id: board._id,
      name: board.name,
      isActive: board.isActive,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSchool?._id, currentSeason?._id]);

  /** 초안을 넣을 보드 화면으로 옮긴다. 그 화면이 준비되면 아래 효과가 초안을 채운다. */
  const goApplyDraft = async (msg: ChatMessage, kind: TPendingDraftApply["kind"], board: TBoardLike) => {
    if (!msg.draft) return;
    const inNewPost = kind !== "activity" && location.pathname.endsWith("/create"); // 다른 보드의 새 글도 같은 화면이다
    if (inNewPost && (await pageContext?.holdsUnsaved?.())) return failApply(notice("saveFirst"));
    setPendingApply({
      msgId: msg.id,
      kind,
      boardId: board._id,
      boardName: board.name || "",
      draft: msg.draft,
      createdAt: Date.now(),
    });
    setMessages((prev) => [
      ...prev,
      {
        id: `a-move-${Date.now()}`,
        role: "assistant",
        ...noticeBubble(notice("moving", { board: board.name || "", dest: kind })),
        skill: msg.skill,
        createdAt: new Date().toISOString(),
      },
    ]);
    // 사용자가 화면을 옮긴 게 아니라 Alter가 옮긴 것이니, 화면이 바뀌어도 이 대화를 이어 간다.
    keepConversationUntilRef.current = Date.now() + 30_000;
    navigate(destinationPath(kind, board._id), { state: destinationState(kind) });
  };

  // 반영 버튼이 넣을 곳이 없으면 아무 반응이 없었다(#814). 실패 까닭을 패널 아래와 대화에 함께 남긴다.
  const failApply = (why: TLocalNotice) => {
    setError(noticeScreen([why]));
    setMessages((prev) => [
      ...prev,
      {
        id: `a-apply-fail-${Date.now()}`,
        role: "assistant",
        ...noticeBubble(why),
        createdAt: new Date().toISOString(),
      },
    ]);
  };
  const NO_PLACE_HERE = notice("noPlaceHere");

  const applyDraft = async (
    msgId: string,
    draftResult: TAlterDraftResult,
    opts: { save?: boolean } = {}
  ) => {
    if (isSyllabusDraft(draftResult)) {
      if (!pageContext?.applyInfoDraft) return failApply(NO_PLACE_HERE);
      const values: Record<string, string> = { ...(draftResult.basics || {}) };
      for (const item of draftResult.items || []) {
        if (item?.field && item?.value) values[item.field] = item.value;
      }
      const result = pageContext.applyInfoDraft(values);
      setAppliedDraftIds((prev) => new Set(prev).add(msgId));
      if (result.applied === 0) {
        setError(i18n.t("alter:apply.nothing"));
      } else {
        setError("");
        setMessages((prev) => [
          ...prev,
          {
            id: `a-applied-${Date.now()}`,
            role: "assistant",
            ...noticeBubble(notice("appliedSyllabus", { n: result.applied })),
            skill: "syllabus-draft",
            createdAt: new Date().toISOString(),
          },
        ]);
      }
      return;
    }

    if (isArchiveDraft(draftResult)) {
      if (!pageContext?.applyArchiveDraft) return failApply(NO_PLACE_HERE);
      const result = pageContext.applyArchiveDraft(draftResult, {
        fillEmptyOnly: draftResult.fillEmptyOnly !== false,
      });
      setAppliedDraftIds((prev) => new Set(prev).add(msgId));
      if (result.applied === 0) {
        setError(i18n.t("alter:apply.noEmpty"));
      } else {
        setError("");
        setMessages((prev) => [
          ...prev,
          {
            id: `a-applied-${Date.now()}`,
            role: "assistant",
            ...noticeBubble(notice("appliedArchive", { n: result.applied })),
            skill: "archive-draft",
            createdAt: new Date().toISOString(),
          },
        ]);
      }
      return;
    }

    if (isDocumentDraft(draftResult)) {
      if (!pageContext?.applyDocumentDraft) return failApply(NO_PLACE_HERE);
      const result = pageContext.applyDocumentDraft({
        title: draftResult.title,
        content: documentMarkdown(draftResult),
      });
      setAppliedDraftIds((prev) => new Set(prev).add(msgId));
      if (!result.applied) {
        setError(i18n.t("alter:apply.noDocument"));
      } else {
        setError("");
        setMessages((prev) => [
          ...prev,
          {
            id: `a-applied-${Date.now()}`,
            role: "assistant",
            ...noticeBubble(notice("appliedDocument")),
            skill: "document-draft",
            createdAt: new Date().toISOString(),
          },
        ]);
      }
      return;
    }

    if (isSourceDraft(draftResult)) {
      const placed = await putSourceDraft(pageContext, draftResult);
      if ("kind" in placed) return failApply(placed);
      setError("");
      setAppliedDraftIds((prev) => new Set(prev).add(msgId));
      setDraftDone((prev) => ({ ...prev, [msgId]: placed }));
      return;
    }

    if (isFormResponseDraft(draftResult)) {
      if (!pageContext?.applyFormResponseDraft) return failApply(NO_PLACE_HERE);
      // 같은 요청에 첨부한 영수증·증빙은 양식의 파일 칸에도 넣는다(Alter 첨부를 양식 첨부로 복사).
      const fileNotes: TLocalNotice[] = [];
      const files: Record<string, TFormFileItem[]> = {};
      const draftIndex = messages.findIndex((m) => m.id === msgId);
      const askMsg = [...messages.slice(0, Math.max(0, draftIndex))]
        .reverse()
        .find((m) => m.role === "user");
      const filePlan = planFormFileAttach({
        fields: pageContext.getFormResponse?.()?.fields || [],
        attachments: (askMsg?.attachments || []).filter(
          (a) => !a.uploading && !!a.key
        ) as { kind: "text" | "image"; name: string; key?: string }[],
        userText: askMsg?.content,
      });
      if ("notice" in filePlan && filePlan.notice) fileNotes.push(filePlan.notice);
      if ("fieldId" in filePlan && currentSeason?._id) {
        for (const att of filePlan.attach) {
          try {
            const res = await fetch(`${alterApiBase()}/alter/attachment/form-file`, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ season: currentSeason._id, key: att.key, name: att.name }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.key) {
              fileNotes.push(data?.message ? notice("attachFailedReason", { name: att.name, reason: data.message, code: data.code }) : notice("attachFailedRetry", { name: att.name }));
              continue;
            }
            (files[filePlan.fieldId] = files[filePlan.fieldId] || []).push(data as TFormFileItem);
          } catch {
            fileNotes.push(notice("attachFailed", { name: att.name }));
          }
        }
        const put = files[filePlan.fieldId]?.length || 0;
        if (put) fileNotes.unshift(notice("attachPut", { n: put, field: filePlan.fieldLabel }));
      }
      const result = pageContext.applyFormResponseDraft({
        byField: draftResult.byField || {},
        fillEmptyOnly:
          draftResult.fillEmptyOnly ?? formResponseFillEmptyOnly,
        files,
      });
      setAppliedDraftIds((prev) => new Set(prev).add(msgId));
      if (!result.applied) {
        setError(
          `${
            result.skipped
              ? i18n.t("alter:apply.noChange")
              : i18n.t("alter:apply.noResponse")
          }${fileNotes.length ? ` ${noticeScreen(fileNotes)}` : ""}`
        );
      } else {
        setError("");
        // 넣은 결과는 카드가 한 줄로 알린다. 첨부를 넣은 소식만 따로 남긴다.
        setDraftDone((prev) => ({ ...prev, [msgId]: { count: result.applied, skipped: result.skipped || 0, undo: result.undo } }));
        if (fileNotes.length) {
          setMessages((prev) => [
            ...prev,
            { id: `a-applied-${Date.now()}`, role: "assistant", ...noticeBubble(...fileNotes), skill: "form-response-draft", createdAt: new Date().toISOString() },
          ]);
        }
      }
      return;
    }

    if (isActivityDraft(draftResult)) {
      if (!pageContext?.applyActivityDraft) return failApply(NO_PLACE_HERE);
      // 반영하면 지금 양식의 문항이 사라지는 경우 한 번 더 묻는다(#765).
      const dropped = droppedActivityFieldLabels(
        pageContext.getActivity?.()?.fields || [],
        (draftResult.fields || []) as any
      );
      if (
        dropped.length > 0 &&
        !(await askConfirm(
          i18n.t(dropped.length > 5 ? "alter:apply.dropConfirmMore" : dropped.length === 1 ? "alter:apply.dropConfirmOne" : "alter:apply.dropConfirmMany", { n: dropped.length, names: dropped.slice(0, 5).map((label) => `「${label}」`).join(", ") }),
          i18n.t("alter:apply.confirm")
        ))
      ) {
        return;
      }
      const result = pageContext.applyActivityDraft({
        title: draftResult.title,
        description: draftResult.description,
        fields: (draftResult.fields || []) as any,
        settings: draftResult.settings,
        rubrics: draftResult.rubrics as any,
        access: draftResult.access as any,
      });
      setAppliedDraftIds((prev) => new Set(prev).add(msgId));
      if (!result.applied) {
        setError(i18n.t("alter:apply.noActivity"));
      } else {
        setError("");
        setMessages((prev) => [
          ...prev,
          {
            id: `a-applied-${Date.now()}`,
            role: "assistant",
            ...noticeBubble(notice("appliedActivity")),
            skill: "activity-draft",
            createdAt: new Date().toISOString(),
          },
        ]);
      }
      return;
    }

    if (isFormDraft(draftResult)) {
      // 활동 편집 화면에서 양식 초안을 반영하면 학원 전체에 보이는 관리자 양식이 따로 생길 수 있다. 막고 까닭을 알린다.
      if (pageContext?.pageType === "activity" && !pageContext?.applyFormDraft) {
        return failApply(notice("adminFormNotHere"));
      }
      const confirmationId = (draftResult as { confirmationId?: string }).confirmationId;
      const plan = formApplyPlan(
        {
          confirmationId,
          writeMode: draftResult.writeMode,
          formType: draftResult.formType,
          title: draftResult.title,
          blocks: draftResult.blocks,
        },
        pageContext?.applyFormDraft
          ? (() => {
              const open = pageContext.getForm?.();
              return { formId: open?.formId || "", blockCount: open?.blocks?.length || 0 };
            })()
          : false
      );
      if (!plan.ok || !confirmationId) {
        return failApply(plan.ok ? notice("needConfirm") : plan.notice);
      }
      try {
        await redeemConfirmation(confirmationId, "apply", currentSeason?._id);
      } catch (err: any) {
        return failApply(err.message ? notice("text", { text: err.raw || err.message, shown: err.message }) : notice("needConfirm"));
      }
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === msgId && msg.confirmation
            ? { ...msg, confirmation: { ...msg.confirmation, status: "consumed" } }
            : msg
        )
      );
      if (plan.target === "editor") {
        if (!pageContext?.applyFormDraft) {
          return failApply(notice("openFormFirst"));
        }
        const result = pageContext.applyFormDraft({
          title: draftResult.title,
          writeMode: draftResult.writeMode,
          formType: draftResult.formType,
          blocks: draftResult.blocks,
          ops: draftResult.ops,
        });
        setAppliedDraftIds((prev) => new Set(prev).add(msgId));
        if (!result.applied) {
          setError(i18n.t("alter:apply.noForm"));
        } else {
          setError("");
          setMessages((prev) => [
            ...prev,
            {
              id: `a-applied-${Date.now()}`,
              role: "assistant",
              ...noticeBubble(notice(draftResult.writeMode === "refine" ? "appliedFormRefine" : "appliedForm")),
              skill: "form-draft",
              createdAt: new Date().toISOString(),
            },
          ]);
        }
        return;
      }
      try {
        await FormAPI.CForm({ data: plan.body });
      } catch (err: any) {
        return failApply(formSaveErrorNotice(err, plan.body.title));
      }
      setAppliedDraftIds((prev) => new Set(prev).add(msgId));
      setError("");
      setMessages((prev) => [
        ...prev,
        {
          id: `a-applied-${Date.now()}`,
          role: "assistant",
          ...noticeBubble(notice(plan.keptOpen ? "savedNewForm" : "savedForm", { title: plan.body.title })),
          skill: "form-draft",
          createdAt: new Date().toISOString(),
        },
      ]);
      return;
    }

    if (isAssessmentGradeDraft(draftResult)) {
      const applyGrade = pageContext?.applyGradeDraft;
      if (!applyGrade) return failApply(NO_PLACE_HERE);
      void (async () => {
        const result = await Promise.resolve(
          applyGrade(
            {
              byField: draftResult.byField,
              final: draftResult.final,
              rows: draftResult.rows,
            },
            {
              fillEmptyOnly:
                draftResult.fillEmptyOnly !== undefined
                  ? !!draftResult.fillEmptyOnly
                  : gradeFillEmptyOnly,
            }
          )
        );
        setAppliedDraftIds((prev) => new Set(prev).add(msgId));
        const appliedCount = result.appliedCount ?? (result.applied ? 1 : 0);
        const skipped = result.skipped ?? 0;
        if (!result.applied) {
          setError(
            i18n.t("alter:apply.noGrade")
          );
        } else {
          setError("");
          setMessages((prev) => [
            ...prev,
            {
              id: `a-applied-${Date.now()}`,
              role: "assistant",
              ...noticeBubble(appliedCount > 1 ? notice("gradeSavedMany", { n: appliedCount, skipped }) : notice("gradeSaved")),
              skill: "assessment-grade",
              createdAt: new Date().toISOString(),
            },
          ]);
        }
      })();
      return;
    }

    if (!isEvalDraft(draftResult) || !draftResult.csv) return;
    // 평가 화면 밖에서 만든 초안: 그 수업 평가 화면으로 가져가 채운다. 저장은 거기서 교사가 한다.
    if (!isEvalDraftPage(draftResult, pageContext)) {
      if (!draftResult.syllabusId) return;
      if (
        !stashEvalDraft({
          syllabusId: draftResult.syllabusId,
          classTitle: draftResult.classTitle,
          csv: draftResult.csv,
          fillEmptyOnly: draftResult.fillEmptyOnly !== false,
        })
      ) {
        setError(i18n.t("alter:apply.evalMoveFailed"));
        return;
      }
      setAppliedDraftIds((prev) => new Set(prev).add(msgId));
      setError("");
      setMessages((prev) => [
        ...prev,
        {
          id: `a-applied-${Date.now()}`,
          role: "assistant",
          ...noticeBubble(notice("evalMoving", { title: draftResult.classTitle || "" })),
          skill: "evaluation-draft",
          createdAt: new Date().toISOString(),
        },
      ]);
      navigate(evalDraftPath(draftResult.syllabusId));
      return;
    }
    if (!pageContext?.applyEvaluationCsv) return;
    const result = pageContext.applyEvaluationCsv(draftResult.csv, {
      fillEmptyOnly: draftResult.fillEmptyOnly !== false,
    });
    setAppliedDraftIds((prev) => new Set(prev).add(msgId));
    if (result.applied === 0) {
      setError(i18n.t("alter:apply.noEmpty"));
    } else {
      setError("");
      let done = notice("evalApplied", { n: result.applied });
      const changedIds = result.changedIds || [];
      if (opts.save && pageContext.saveEvaluationRows && changedIds.length) {
        const saved = await pageContext.saveEvaluationRows(changedIds);
        done = notice(saved.failed ? "evalSavedPartial" : "evalSaved", { n: result.applied, saved: saved.saved, failed: saved.failed });
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-applied-${Date.now()}`,
          role: "assistant",
          ...noticeBubble(done),
          skill: "evaluation-draft",
          createdAt: new Date().toISOString(),
        },
      ]);
    }
  };

  const toggleLabel = (
    label: string,
    list: string[],
    setList: (next: string[]) => void
  ) => {
    if (list.includes(label)) {
      setList(list.filter((l) => l !== label));
    } else {
      setList([...list, label]);
    }
  };

  const toggleStudentId = (studentId: string) => {
    setEvalSelectedStudentIds((prev) => {
      if (prev.includes(studentId)) {
        return prev.filter((id) => id !== studentId);
      }
      if (prev.length >= EVAL_DRAFT_MAX) return prev;
      return [...prev, studentId];
    });
  };

  const toggleArchiveStudentId = (studentId: string) => {
    setArchiveSelectedStudentIds((prev) => {
      if (prev.includes(studentId)) {
        return prev.filter((id) => id !== studentId);
      }
      if (prev.length >= EVAL_DRAFT_MAX) return prev;
      return [...prev, studentId];
    });
  };

  const selectDefaultStudentBatch = () => {
    setEvalSelectedStudentIds(
      evalCandidateStudents
        .slice(0, Math.min(EVAL_DRAFT_DEFAULT_BATCH, EVAL_DRAFT_MAX))
        .map((s) => s.studentId)
    );
  };

  const selectAllCandidateStudents = () => {
    setEvalSelectedStudentIds(
      evalCandidateStudents.slice(0, EVAL_DRAFT_MAX).map((s) => s.studentId)
    );
  };

  const selectDefaultArchiveStudentBatch = () => {
    setArchiveSelectedStudentIds(
      archiveCandidateStudents
        .slice(0, Math.min(EVAL_DRAFT_DEFAULT_BATCH, EVAL_DRAFT_MAX))
        .map((s) => s.studentId)
    );
  };

  const selectAllArchiveCandidateStudents = () => {
    setArchiveSelectedStudentIds(
      archiveCandidateStudents.slice(0, EVAL_DRAFT_MAX).map((s) => s.studentId)
    );
  };

  const toggleGradeStudentId = (rowId: string) => {
    setGradeSelectedRowIds((prev) => {
      if (prev.includes(rowId)) {
        return prev.filter((id) => id !== rowId);
      }
      if (prev.length >= EVAL_DRAFT_MAX) return prev;
      return [...prev, rowId];
    });
  };

  const selectDefaultGradeStudentBatch = () => {
    setGradeSelectedRowIds(
      gradeCandidateStudents
        .slice(0, Math.min(EVAL_DRAFT_DEFAULT_BATCH, EVAL_DRAFT_MAX))
        .map((s) => s.studentId)
    );
  };

  const selectAllGradeCandidateStudents = () => {
    setGradeSelectedRowIds(
      gradeCandidateStudents.slice(0, EVAL_DRAFT_MAX).map((s) => s.studentId)
    );
  };

  let pageDataHint: {
    included: number;
    total: number;
    isPartial: boolean;
  } | null = null;
  if (pageContext?.getChatSnapshot) {
    try {
      const snap = pageContext.getChatSnapshot({ dataExpand });
      if (snap) {
        const included = Array.isArray(snap.items) ? snap.items.length : 0;
        const total =
          typeof snap.totalCount === "number" ? snap.totalCount : included;
        if (total > 0 || included > 0) {
          pageDataHint = {
            included,
            total: Math.max(total, included),
            isPartial: !!snap.isPartial || included < total,
          };
        }
      }
    } catch {
      // 스냅샷 생성 실패 시 패널 UI는 유지하고 힌트만 숨긴다
      pageDataHint = null;
    }
  }

  const pageDataHintText = (() => {
    if (!pageDataHint) return "";
    const { included, total, isPartial } = pageDataHint;
    // 목록형: 포함된 행/전체 행. 문서형(1건·필드만 잘림): 건수만.
    if (isPartial && included < total) {
      return i18n.t("alter:data.hintOf", { included, total });
    }
    if (isPartial) {
      return i18n.t(total === 1 ? "alter:data.hintPartialOne" : "alter:data.hintPartialMany", { total });
    }
    return i18n.t(total === 1 ? "alter:data.hintOne" : "alter:data.hintMany", { total });
  })();

  const showDataExpandBadge =
    !!pageContext?.getChatSnapshot &&
    !!pageDataHint &&
    pageDataHint.total > DATA_EXPAND_BADGE_MIN_TOTAL;

  // 50건 이하로 줄면 확대 모드·뱃지 모두 정리
  useEffect(() => {
    if (dataExpand && !showDataExpandBadge) {
      setDataExpand(false);
    }
  }, [dataExpand, showDataExpandBadge]);

  const pageDataEmptySubtitle = (() => {
    if (!pageDataHint) {
      return i18n.t("alter:panel.emptySubtitle");
    }
    const { included, total, isPartial } = pageDataHint;
    if (isPartial && included < total) {
      return dataExpand
        ? i18n.t("alter:data.onlyExpand", { included, total })
        : showDataExpandBadge
          ? i18n.t("alter:data.onlyBadge", { included, total })
          : i18n.t("alter:data.only", { included, total });
    }
    if (isPartial) {
      return i18n.t("alter:data.basedPartial");
    }
    return i18n.t(total === 1 ? "alter:data.basedOne" : "alter:data.basedMany", { total });
  })();

  const contextLabel = screenLabel(pageContext, navNameShown || headingName);

  const inSyllabusPrep = showPrep && selectedSkill === "syllabus-draft";
  const inEvalPrep = showPrep && selectedSkill === "evaluation-draft";
  const inArchivePrep = showPrep && selectedSkill === "archive-draft";
  const inDocPrep = showPrep && selectedSkill === "document-draft";
  /** 새로 쓰거나 스타일 문서를 다듬을 때만 스타일을 고른다 */
  const shownDocLook = inDocPrep && (docWriteMode === "create" || styledBase(messages, documentNow())) ? docLook : null;
  const inSourcePrep = showPrep && isSourceSkill(selectedSkill);
  const inDocReviewPrep = showPrep && selectedSkill === "document-review";
  const inFormResponsePrep = showPrep && selectedSkill === "form-response-draft";
  const inActivityPrep = showPrep && selectedSkill === "activity-draft";
  const inFormPrep = showPrep && selectedSkill === "form-draft";
  const inGradePrep = showPrep && selectedSkill === "assessment-grade";
  const inSearchPrep = showPrep && selectedSkill === "search";
  const inPrep =
    inSyllabusPrep || inEvalPrep || inArchivePrep || inDocPrep || inSourcePrep || inDocReviewPrep ||
    inFormResponsePrep || inActivityPrep || inFormPrep || inGradePrep || inSearchPrep;

  const prepKind = prepKindFromSkill(showPrep, selectedSkill);
  // 계획 카드의 「AI 작업 요청」으로 맡길 일(1b). 학생은 맡기지 않는다.
  const prepAiTask = currentRegistration?.role === "student" ? null : planAiTaskMode(prepKind, { refine: (prepKind === "document" ? docWriteMode : activityWriteMode) === "refine", screen: reviseFromScreen(pageContext), formType: pageContext?.getForm?.()?.formType });

  const putWhenReady = useSourceAutoPut(messages, pageContext, applyDraft);

  const formResponseWritableFields = (() => {
    if (!inFormResponsePrep) return [];
    const snap = pageContext?.getFormResponse?.();
    return (snap?.fields || []).filter((f) =>
      FORM_RESPONSE_WRITABLE_TYPES.has(String(f.type))
    );
  })();

  const skillChips = visibleSkillChips({
    auth: currentUser?.auth,
    registrationRole: currentRegistration?.role,
    suggested,
    selected: conversationId ? selectedSkill : undefined,
  });
  const skillOnReopen = useOpenSourceSkill({ page: pageContext, selected: selectedSkill, chips: skillChips, select: (skill) => selectSkill(skill, false) });

  // 상단 채팅과 같은 세 가지 크기: 팝업, 크게(옆으로 넓게), 전체 화면(상단바 아래 가득).
  const sizeControls = {
    isExpanded,
    onToggleExpand: isFullscreen ? undefined : () => setIsExpanded((v) => !v),
    isFullscreen,
    onToggleFullscreen: toggleFullscreen,
  };

  const showLibraryEntry = canAccessAlterLibrary({
    auth: currentUser?.auth,
    role: currentRegistration?.role,
    school: currentSchool,
    season: currentSeason,
    userId: currentUser?._id,
    user: currentUser,
  });
  const libraryBtn = showLibraryEntry ? (
    <button
      type="button"
      className={style.actionBtn}
      onClick={() => {
        onClose();
        navigate("/library");
      }}
      title={i18n.t("alter:panel.library")}
    >
      {i18n.t("alter:panel.library")}
    </button>
  ) : null;


  const prepSummaryParts = () => buildPrepSummaryParts({
    prepKind,
    evalTargetCount: evalTargetLabels.length > 0 ? evalTargetLabels.length : defaultTargetLabels.length,
    evalStudentCount: evalSelectedIds.length,
    evalFillEmptyOnly,
    archiveTargetCount: archiveTargetLabels.length > 0 ? archiveTargetLabels.length : defaultArchiveTargetLabels.length,
    archiveStudentCount: archiveSelectedIds.length,
    archiveFillEmptyOnly,
    archiveWriteMode,
    docWriteMode,
    docTypeLabel: docTypeLabel(docType),
    ownParts: isSourceSkill(selectedSkill) ? sourcePreps[selectedSkill].parts : shownDocLook ? [docLook.said] : [],
    formResponseFieldCount:
      formResponseTargetFieldIds.length > 0
        ? formResponseTargetFieldIds.length
        : formResponseWritableFields.length,
    formResponseFillEmptyOnly, formResponseWriteMode, formResponseFields: formResponseWritableFields,
    formResponsePastCount: pastResponsesShown(pastResponses),
    activityFormTypeLabel: activityFormTypeLabel(activityFormType),
    activityWriteMode,
    formWriteMode,
    formTypeLabel: adminFormTypeLabel(
      pageContext?.getForm?.()?.formType || ""
    ),
    gradeFillEmptyOnly,
    gradeStudentCount: gradeSelectedIds.length,
    searchSeasonScope,
    guidelineCount:
      prepKind === "syllabus"
        ? syllabusSelectedGuidelineIds.length
        : prepKind === "document-review"
          ? docReviewSelectedGuidelineIds.length
          : prepKind === "evaluation"
            ? evalSelectedGuidelineIds.length
            : undefined,
  });

  const modeLabel = alterModeLabel(inPrep);
  const modeTitle = alterModeTitle(inPrep);

  /** 설정 카드 기록용 현재 설정. 학생은 개수만 넣는다(이름·id 없음). */
  const setupSnapshot = (): SetupSnapshot => {
    switch (prepKind) {
      case "search":
        return { searchSeasonScope };
      case "syllabus":
        return { guidelineIds: syllabusSelectedGuidelineIds };
      case "evaluation":
        return {
          targetLabels:
            evalTargetLabels.length > 0 ? evalTargetLabels : defaultTargetLabels,
          contextLabels: evalContextLabels,
          scope: evalScope,
          fillEmptyOnly: evalFillEmptyOnly,
          studentCount: evalSelectedIds.length,
          guidelineIds: evalSelectedGuidelineIds,
        };
      case "archive":
        return {
          targetLabels:
            archiveTargetLabels.length > 0
              ? archiveTargetLabels
              : defaultArchiveTargetLabels,
          contextLabels:
            archiveContextLabels.length > 0
              ? archiveContextLabels
              : defaultArchiveContextLabels,
          writeMode: archiveWriteMode,
          scope: archiveScope,
          fillEmptyOnly: archiveFillEmptyOnly,
          studentCount: archiveSelectedIds.length,
          guidelineIds: archiveSelectedGuidelineIds,
        };
      case "document":
        return {
          writeMode: docWriteMode,
          docTypeLabel: docTypeLabel(docType),
          look: shownDocLook ? docLook.said : undefined,
          guidelineIds: docSelectedGuidelineIds,
        };
      case "deck":
        return { deck: deckPrep.said, look: deckPrep.saidLook };
      case "sheet":
        return { sheetPlace: sheetPrep.said, look: sheetPrep.look.said };
      case "site":
        return { look: sitePrep.look.said };
      case "document-review":
        return {
          guidelineIds: docReviewSelectedGuidelineIds,
          learningIds: docReviewSelectedLearningIds,
        };
      case "form-response":
        return {
          writeMode: formResponseWriteMode,
          targetFieldCount:
            formResponseTargetFieldIds.length > 0
              ? formResponseTargetFieldIds.length
              : formResponseWritableFields.length,
          fillEmptyOnly: formResponseFillEmptyOnly,
          guidelineIds: formResponseSelectedGuidelineIds,
        };
      case "activity":
        return {
          writeMode: activityWriteMode,
          formTypeLabel: activityFormTypeLabel(activityFormType),
          guidelineIds: activitySelectedGuidelineIds,
        };
      case "form":
        return {
          writeMode: formWriteMode,
          formTypeLabel: adminFormTypeLabel(
            pageContext?.getForm?.()?.formType || ""
          ),
          guidelineIds: formSelectedGuidelineIds,
        };
      case "assessment-grade":
        return {
          scope: gradeScope,
          fillEmptyOnly: gradeFillEmptyOnly,
          studentCount: gradeSelectedIds.length,
        };
      default:
        return {};
    }
  };

  /** 입력창 보내기와 설정 카드 주 버튼이 같이 쓰는 시작 조건 */
  const startGate = {
    prepKind,
    writeMode: refineWriteMode,
    hasInput: !!(planText ?? draft).trim() || sourceAttachments.length > 0, // 계획 카드가 기다리면 보낸 말이 입력이다
    isWorking,
    isRefining,
    attachUploading,
    usageLimitExceeded,
  };
  const canStart = canStartPrep(startGate);
  /** 이 설정의 결과가 이미 있으면 입력창은 결과에 대한 질문(chat)만 보낸다. 다시 작성은 카드 버튼으로 */
  const prepHasResult = hasPrepResult(prepKind, messages);
  const composerNext = composerAction({ ...startGate, hasResult: prepHasResult });
  const starState = alterStarState({ isWorking: viewWorking, justAnswered });
  /** 입력창 보내기(단추·Enter) */
  const sendComposer = () => {
    const text = draft.trim();
    const asked = messages[messages.length - 1];
    // 스킬이 방금 되물었으면 입력창에 쓴 말도 그 답이다. 묻기만 한 말은 평소대로 보낸다.
    if (text && !isWorking && askingSkill(asked) && !asksInsteadOfDrafting(text)) {
      setDraft("");
      answerAsk(text, asked);
    } else if (composerNext === "startPrep") {
      setPlanText(text || planText || ""); setDraft(""); setPrepCollapsed(true); // 보낸 뒤 답으로 계획 카드(시안)
    } else if (composerNext === "askChat" || composerNext === "refineResult") sendFollowUp();
    else if (composerNext === "send") sendDraft();
  };

  const prepDock = (
    <SkillPrepDock
      prepKind={prepKind}
      skillSettingsLoading={skillSettingsLoading}
      pageContext={pageContext}
      expandedGuidelineId={expandedGuidelineId}
      setExpandedGuidelineId={setExpandedGuidelineId}
      toggleLabel={toggleLabel}
      teacherEditableFields={teacherEditableFields}
      allEvalLabels={allEvalLabels}
      evalTargetLabels={evalTargetLabels}
      setEvalTargetLabels={setEvalTargetLabels}
      evalContextLabels={evalContextLabels}
      setEvalContextLabels={setEvalContextLabels}
      evalScope={evalScope}
      setEvalScope={setEvalScope}
      evalFillEmptyOnly={evalFillEmptyOnly}
      setEvalFillEmptyOnly={setEvalFillEmptyOnly}
      evalCandidateStudents={evalCandidateStudents}
      evalSelectedIds={evalSelectedIds}
      toggleStudentId={toggleStudentId}
      selectDefaultStudentBatch={selectDefaultStudentBatch}
      selectAllCandidateStudents={selectAllCandidateStudents}
      clearEvalStudents={() => setEvalSelectedStudentIds([])}
      evalGuidelineItems={evalGuidelineItems}
      evalSelectedGuidelineIds={evalSelectedGuidelineIds}
      setEvalSelectedGuidelineIds={setEvalSelectedGuidelineIds}
      archiveInputFields={archiveInputFields}
      archiveReferenceFields={archiveReferenceFields}
      archiveWriteMode={archiveWriteMode}
      setArchiveWriteMode={setArchiveWriteMode}
      archiveTargetLabels={archiveTargetLabels}
      setArchiveTargetLabels={setArchiveTargetLabels}
      archiveContextLabels={archiveContextLabels}
      setArchiveContextLabels={setArchiveContextLabels}
      archiveScope={archiveScope}
      setArchiveScope={setArchiveScope}
      archiveFillEmptyOnly={archiveFillEmptyOnly}
      setArchiveFillEmptyOnly={setArchiveFillEmptyOnly}
      archiveGuidelineItems={archiveGuidelineItems}
      archiveSelectedGuidelineIds={archiveSelectedGuidelineIds}
      setArchiveSelectedGuidelineIds={setArchiveSelectedGuidelineIds}
      archiveCandidateStudents={archiveCandidateStudents}
      archiveSelectedIds={archiveSelectedIds}
      toggleArchiveStudentId={toggleArchiveStudentId}
      selectDefaultArchiveStudentBatch={selectDefaultArchiveStudentBatch}
      selectAllArchiveCandidateStudents={selectAllArchiveCandidateStudents}
      clearArchiveStudents={() => setArchiveSelectedStudentIds([])}
      syllabusGuidelineItems={syllabusGuidelineItems}
      syllabusSelectedGuidelineIds={syllabusSelectedGuidelineIds}
      setSyllabusSelectedGuidelineIds={setSyllabusSelectedGuidelineIds}
      docWriteMode={docWriteMode}
      setDocWriteMode={setDocWriteMode}
      docType={docType}
      setDocType={setDocType}
      deck={deckPrep}
      sheet={sheetPrep}
      siteLook={sitePrep.look}
      docLook={shownDocLook}
      docGuidelineItems={docGuidelineItems}
      docSelectedGuidelineIds={docSelectedGuidelineIds}
      setDocSelectedGuidelineIds={setDocSelectedGuidelineIds}
      docReviewGuidelineItems={docReviewGuidelineItems}
      docReviewSelectedGuidelineIds={docReviewSelectedGuidelineIds}
      setDocReviewSelectedGuidelineIds={setDocReviewSelectedGuidelineIds}
      docReviewLearningItems={docReviewLearningItems}
      docReviewSelectedLearningIds={docReviewSelectedLearningIds}
      setDocReviewSelectedLearningIds={setDocReviewSelectedLearningIds}
      formResponseWritableFields={formResponseWritableFields}
      formResponseWriteMode={formResponseWriteMode}
      setFormResponseWriteMode={setFormResponseWriteMode}
      formResponseFillEmptyOnly={formResponseFillEmptyOnly}
      setFormResponseFillEmptyOnly={setFormResponseFillEmptyOnly}
      pastResponses={pastResponses}
      formResponseTargetFieldIds={formResponseTargetFieldIds}
      setFormResponseTargetFieldIds={setFormResponseTargetFieldIds}
      formResponseGuidelineItems={formResponseGuidelineItems}
      formResponseSelectedGuidelineIds={formResponseSelectedGuidelineIds}
      setFormResponseSelectedGuidelineIds={setFormResponseSelectedGuidelineIds}
      activityWriteMode={activityWriteMode}
      setActivityWriteMode={setActivityWriteMode}
      activityFormType={activityFormType}
      setActivityFormType={setActivityFormType}
      activityGuidelineItems={activityGuidelineItems}
      activitySelectedGuidelineIds={activitySelectedGuidelineIds}
      setActivitySelectedGuidelineIds={setActivitySelectedGuidelineIds}
      formWriteMode={formWriteMode}
      setFormWriteMode={setFormWriteMode}
      formTypeLabel={adminFormTypeLabel(
        pageContext?.getForm?.()?.formType || ""
      )}
      formGuidelineItems={formGuidelineItems}
      formSelectedGuidelineIds={formSelectedGuidelineIds}
      setFormSelectedGuidelineIds={setFormSelectedGuidelineIds}
      gradeFillEmptyOnly={gradeFillEmptyOnly}
      setGradeFillEmptyOnly={setGradeFillEmptyOnly}
      gradeScope={gradeScope}
      setGradeScope={setGradeScope}
      gradeCandidateStudents={gradeCandidateStudents}
      gradeSelectedIds={gradeSelectedIds}
      toggleGradeStudentId={toggleGradeStudentId}
      selectDefaultGradeStudentBatch={selectDefaultGradeStudentBatch}
      selectAllGradeCandidateStudents={selectAllGradeCandidateStudents}
      clearGradeStudents={() => setGradeSelectedRowIds([])}
      searchSeasonScope={searchSeasonScope}
      setSearchSeasonScope={setSearchSeasonScope}
    />
  );

  const attachDisabled =
    isWorking || attachUploading || sourceAttachments.length >= 3;

  const driveAttach = useDriveAttach({ max: 3 - sourceAttachments.length, accepts: isAlterFileName, onFiles: (files) => void handleAttachFiles(files) });

  const attachButton = (
    <div className={chatUiStyle.actionMenuWrap} ref={attachMenuRef}>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        multiple
        hidden
        onChange={(e) => void handleAttachFiles(e.target.files)}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept={ALTER_FILE_ACCEPT}
        multiple
        hidden
        onChange={(e) => void handleAttachFiles(e.target.files)}
      />
      <button
        type="button"
        className={chatUiStyle.slotBtn}
        onClick={() => setAttachMenuOpen((v) => !v)}
        aria-label={i18n.t("alter:attach.attach")}
        title={i18n.t("alter:attach.photoFile")}
        aria-expanded={attachMenuOpen}
        disabled={attachDisabled}
      >
        <Svg type="plus" width="20px" height="20px" />
      </button>
      {attachMenuOpen && (
        <div className={chatUiStyle.composerMenu} role="menu">
          <button
            type="button"
            className={`${chatUiStyle.composerMenuItem} ${style.attachMenuItem}`}
            role="menuitem"
            disabled={attachDisabled}
            onClick={() => imageInputRef.current?.click()}
          >
            <Svg type="image" width="18px" height="18px" />
            {i18n.t("alter:attach.photo")}
          </button>
          <button
            type="button"
            className={`${chatUiStyle.composerMenuItem} ${style.attachMenuItem}`}
            role="menuitem"
            disabled={attachDisabled}
            onClick={() => fileInputRef.current?.click()}
          >
            <Svg type="file" width="18px" height="18px" />
            {i18n.t("alter:attach.file")}
          </button>
          {driveAttach.open && (
            <button
              type="button"
              className={`${chatUiStyle.composerMenuItem} ${style.attachMenuItem}`}
              role="menuitem"
              disabled={attachDisabled}
              onClick={() => {
                setAttachMenuOpen(false);
                driveAttach.open?.();
              }}
            >
              <Svg type="folder" width="18px" height="18px" />
              {i18n.t("boards:drive.attach.title")}
            </button>
          )}
        </div>
      )}
      {driveAttach.layer}
    </div>
  );

  const renderAttachmentBlock = (
    items: TAlterAttachment[],
    opts?: { removable?: boolean; onRemove?: (index: number) => void }
  ) => (
    <div className={style.msgAttachList}>
      {items.map((a, index) => (
        <div
          key={`${a.kind}-${a.name}-${index}`}
          className={`${style.msgAttachItem} ${
            a.kind === "image" ? style.msgAttachImage : style.msgAttachFile
          } ${a.uploading ? style.msgAttachUploading : ""}`}
        >
          {a.kind === "image" && a.previewUrl ? (
            <img src={a.previewUrl} alt={a.name} className={style.msgAttachImg} />
          ) : (
            <div className={style.msgAttachFileInner}>
              <Svg type="file" width="18px" height="18px" />
              <span className={style.msgAttachFileName} title={a.name}>
                {a.uploading ? i18n.t("alter:attach.uploadingNamed", { name: a.name }) : attachmentLabel(a)}
              </span>
            </div>
          )}
          {opts?.removable ? (
            <button
              type="button"
              className={style.attachChipRemove}
              onClick={() => opts.onRemove?.(index)}
              aria-label={i18n.t("alter:attach.remove", { name: a.name })}
              disabled={isWorking || a.uploading}
            >
              ×
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );

  const attachmentChips =
    sourceAttachments.length > 0 ? (
      <div className={style.attachChipRow}>
        {renderAttachmentBlock(sourceAttachments, {
          removable: true,
          onRemove: removeAttachment,
        })}
      </div>
    ) : null;

  const historySkillCounts = useMemo(() => {
    const counts = new Map<TAlterSkillId, number>();
    for (const c of conversations) {
      const skill = normalizeSkillId(c.lastSkill);
      counts.set(skill, (counts.get(skill) || 0) + 1);
    }
    return counts;
  }, [conversations]);

  const historySkillChips = useMemo(() => {
    const order = Object.keys(SKILL_LABEL) as TAlterSkillId[];
    return order
      .filter((id) => (historySkillCounts.get(id) || 0) > 0)
      .map((id) => ({
        id,
        label: skillName(id),
        count: historySkillCounts.get(id) || 0,
      }));
  }, [historySkillCounts]);

  const filteredConversations = useMemo(() => {
    if (historySkillFilter === "all") return conversations;
    return conversations.filter(
      (c) => normalizeSkillId(c.lastSkill) === historySkillFilter
    );
  }, [conversations, historySkillFilter]);

  const selectableFilteredIds = useMemo(
    () =>
      filteredConversations
        .filter((c) => runningConversationId !== c._id)
        .map((c) => c._id),
    [filteredConversations, runningConversationId]
  );

  const allFilteredSelected =
    selectableFilteredIds.length > 0 &&
    selectableFilteredIds.every((id) => selectedHistoryIds.has(id));

  const toggleHistorySelect = (id: string) => {
    setSelectedHistoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedHistoryIds((prev) => {
        const next = new Set(prev);
        selectableFilteredIds.forEach((id) => next.delete(id));
        return next;
      });
      return;
    }
    setSelectedHistoryIds((prev) => {
      const next = new Set(prev);
      selectableFilteredIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const historyListView = (
    <>
      <ChatPanelHeader
        {...(isFullscreen ? {} : sizeControls)}
        title="Alter"
        leading={
          <span
            className={`${style.iconStar} ${style.headerIcon}`}
            aria-hidden
          />
        }
        actions={
          <>
            {conversations.length > 0 ? (
              <button
                type="button"
                className={style.actionBtn}
                onClick={() => {
                  if (historySelectMode) exitHistorySelectMode();
                  else {
                    setHistorySelectMode(true);
                    clearHistorySelection();
                    setRenamingId(null);
                  }
                }}
                disabled={historyDeleting}
                aria-pressed={historySelectMode}
              >
                {historySelectMode ? i18n.t("alter:history.cancelSelect") : i18n.t("alter:history.select")}
              </button>
            ) : null}
            {libraryBtn}
          </>
        }
        onClose={isFullscreen ? undefined : onClose}
        closeTitle={i18n.t("alter:panel.closeWindow")}
      />
      <div className={chatUiStyle.listShell}>
        {conversations.length > 0 || historyQuery ? (
          <div className={style.historySearchRow}>
            <input
              type="search"
              className={style.historySearchInput}
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder={i18n.t("alter:history.searchPlaceholder")}
              aria-label={i18n.t("alter:history.search")}
            />
          </div>
        ) : null}
        {conversations.length > 0 && historySkillChips.length > 0 ? (
          <div
            className={style.historyFilterRow}
            role="tablist"
            aria-label={i18n.t("alter:history.skillFilter")}
          >
            <button
              type="button"
              role="tab"
              aria-selected={historySkillFilter === "all"}
              className={`${style.historyFilterChip} ${
                style.historyFilterToneAll
              } ${historySkillFilter === "all" ? style.active : ""}`}
              onClick={() => {
                setHistorySkillFilter("all");
                clearHistorySelection();
              }}
            >
              {i18n.t("alter:history.all", { n: conversations.length })}
            </button>
            {historySkillChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={historySkillFilter === chip.id}
                className={`${style.historyFilterChip} ${
                  skillToneClass(chip.id)
                } ${historySkillFilter === chip.id ? style.active : ""}`}
                onClick={() => {
                  setHistorySkillFilter(chip.id);
                  clearHistorySelection();
                }}
                title={skillChipHint(chip.id)}
              >
                {chip.label} {chip.count}
              </button>
            ))}
          </div>
        ) : null}
        {historySelectMode && filteredConversations.length > 0 ? (
          <div className={style.historySelectBar}>
            <label className={style.historySelectAll}>
              <input
                type="checkbox"
                checked={allFilteredSelected}
                disabled={
                  selectableFilteredIds.length === 0 || historyDeleting
                }
                onChange={toggleSelectAllFiltered}
              />
              <span>
                {allFilteredSelected
                  ? i18n.t("alter:prep.clear")
                  : i18n.t("alter:history.selectAllShown", { n: selectableFilteredIds.length })}
              </span>
            </label>
            <span className={style.historySelectCount}>
              {i18n.t("alter:history.selectedCount", { n: selectedHistoryIds.size })}
            </span>
          </div>
        ) : null}
        <div className={chatUiStyle.listItems}>
          {error && <div className={style.error}>{error}</div>}
          {historyLoading ? (
            <div className={chatUiStyle.loading}>{i18n.t("alter:panel.loading")}</div>
          ) : conversations.length === 0 ? (
            <ChatEmptyState
              icon={
                <span
                  className={style.iconStar}
                  style={{ width: 40, height: 40 }}
                  aria-hidden
                />
              }
              title={historySearch ? i18n.t("alter:history.noMatch", { q: historySearch }) : i18n.t("alter:history.none")}
              subtitle={
                historySearch
                  ? i18n.t("alter:history.searchEmptyHint")
                  : i18n.t("alter:history.emptyHint")
              }
              action={
                <Button
                  type="ghost"
                  onClick={startNewConversation}
                >
                  {i18n.t("alter:history.startNew")}
                </Button>
              }
            />
          ) : filteredConversations.length === 0 ? (
            <ChatEmptyState
              icon={
                <span
                  className={style.iconStar}
                  style={{ width: 40, height: 40 }}
                  aria-hidden
                />
              }
              title={i18n.t("alter:history.noneForSkill")}
              subtitle={i18n.t("alter:history.noneForSkillHint")}
            />
          ) : (
            filteredConversations.map((c) => {
              const skillTag = skillDisplayName(c.lastSkill);
              const isRenaming = renamingId === c._id;
              const rowWorking = runningConversationId === c._id;
              return (
                <ChatListRow
                  key={c._id}
                  title={conversationListTitle(c)}
                  count={c.messageCount}
                  time={c.status === "working" ? i18n.t("alter:history.workingTime", { time: formatAlterListTime(c.lastMessageAt) }) : formatAlterListTime(c.lastMessageAt)}
                  preview={
                    c.matchPreview || c.lastMessagePreview || c.seasonLabel || listScreenTag(c) ? (
                      <>
                        {listScreenTag(c) ? (
                          <span className={style.listSeasonTag}>{listScreenTag(c)}</span>
                        ) : null}
                        {listScreenTag(c) && (c.matchPreview || c.lastMessagePreview || c.seasonLabel) ? " · " : null}
                        {c.matchPreview || c.lastMessagePreview ? (
                          <span className={style.listPreviewText}>
                            {c.matchPreview || listPreviewShown(c.lastMessagePreview)}
                          </span>
                        ) : null}
                        {(c.matchPreview || c.lastMessagePreview) && c.seasonLabel ? " · " : null}
                        {c.seasonLabel ? (
                          <span className={style.listSeasonTag}>
                            {c.seasonLabel}
                          </span>
                        ) : null}
                      </>
                    ) : undefined
                  }
                  active={conversationId === c._id}
                  selectable={historySelectMode}
                  selected={selectedHistoryIds.has(c._id)}
                  selectDisabled={rowWorking || historyDeleting}
                  onToggleSelect={() => toggleHistorySelect(c._id)}
                  leading={
                    skillTag ? (
                      <span
                        className={`${style.skillTag} ${skillToneClass(
                          c.lastSkill
                        )}`}
                        aria-label={i18n.t("alter:history.skillAria", { name: skillTag })}
                      >
                        {skillTag}
                      </span>
                    ) : (
                      <span
                        className={style.iconStar}
                        style={{ width: 28, height: 28 }}
                        aria-hidden
                      />
                    )
                  }
                  onClick={() => void openConversation(c._id, c)}
                  titleEdit={
                    !historySelectMode && isRenaming
                      ? {
                          value: renameDraft,
                          onChange: setRenameDraft,
                          onSubmit: () => void submitRenameConversation(),
                          onCancel: cancelRenameConversation,
                        }
                      : undefined
                  }
                  menuItems={
                    historySelectMode
                      ? undefined
                      : [
                          {
                            key: "rename",
                            label: i18n.t("alter:history.rename"),
                            icon: (
                              <Svg type="edit" width="16px" height="16px" />
                            ),
                            onClick: () => beginRenameConversation(c),
                          },
                          {
                            key: "delete",
                            label: i18n.t("alter:ui.delete"),
                            danger: true,
                            icon: (
                              <Svg type="trash" width="16px" height="16px" />
                            ),
                            onClick: () => void deleteConversation(c._id),
                          },
                        ]
                  }
                />
              );
            })
          )}
        </div>
        <div className={chatUiStyle.listFooter}>
          {historySelectMode ? (
            <>
              <Button
                type="ghost"
                onClick={() =>
                  void bulkDeleteConversations(
                    Array.from(selectedHistoryIds)
                  )
                }
                disabled={
                  historyDeleting || selectedHistoryIds.size === 0
                }
                style={{ width: "100%" }}
              >
                {historyDeleting
                  ? i18n.t("alter:history.deleting")
                  : i18n.t("alter:history.deleteSelected", { n: selectedHistoryIds.size })}
              </Button>
              {historySkillFilter !== "all" &&
              filteredConversations.length > 0 ? (
                <Button
                  type="ghost"
                  onClick={() =>
                    void bulkDeleteConversations(
                      filteredConversations.map((c) => c._id)
                    )
                  }
                  disabled={historyDeleting}
                  style={{ width: "100%" }}
                >
                  {i18n.t("alter:history.deleteBadge")}
                </Button>
              ) : null}
            </>
          ) : (
            <>
              {historyHasMore ? (
                <Button
                  type="ghost"
                  onClick={() => void loadConversations({ append: true })}
                  disabled={historyLoadingMore}
                  style={{ width: "100%" }}
                >
                  {historyLoadingMore ? i18n.t("alter:panel.loading") : i18n.t("alter:history.loadMore")}
                </Button>
              ) : null}
              <Button
                type="ghost"
                onClick={startNewConversation}
                style={{ width: "100%" }}
              >
                {i18n.t("alter:history.newChat")}
              </Button>
            </>
          )}
        </div>
      </div>
    </>
  );

  const conversationView = (
    <>
      <ChatPanelHeader
        {...sizeControls}
        title={shownConversationTitle(conversationTitle)}
        leading={<AlterStarIcon size={16} state={starState} />}
        subtitle={viewWorking ? i18n.t("alter:panel.working") : undefined}
        onBack={isFullscreen ? undefined : openHistoryList}
        actions={
          <>
            {viewWorking && (
              <button
                type="button"
                className={style.actionBtn}
                onClick={cancelWorking}
              >
                {i18n.t("alter:panel.stop")}
              </button>
            )}
          </>
        }
        onClose={onClose}
        closeTitle={i18n.t("alter:panel.closeWindow")}
      />

      <div className={style.contextBar}>
        <span className={style.modeBadge} title={modeTitle}>
          {modeLabel}
        </span>
        <span>
          {i18n.t("alter:panel.screen", { name: contextLabel })}
          {currentRegistration?.role
            ? i18n.t(`alter:panel.role.${currentRegistration.role === "teacher" ? "teacher" : currentRegistration.role === "parent" ? "parent" : "student"}`)
            : ""}
          {pageDataHintText ? ` · ${pageDataHintText}` : ""}
        </span>
        {showDataExpandBadge ? (
          <button
            type="button"
            className={`${style.dataExpandBadge}${
              dataExpand ? ` ${style.dataExpandBadgeActive}` : ""
            }`}
            aria-pressed={dataExpand}
            title={
              dataExpand
                ? i18n.t("alter:data.expandOn")
                : i18n.t("alter:data.expandOff")
            }
            onClick={() => setDataExpand((v) => !v)}
          >
            {i18n.t("alter:data.expand")}
          </button>
        ) : null}
      </div>

      <div className={style.body}>
        {error && <div className={style.error}>{error}</div>}

        {messages.length === 0 && !inPrep && (
          <ChatEmptyState
            icon={
              <Svg
                type="send"
                width="40px"
                height="40px"
                style={{ fill: "var(--accent-4, #ccc)" }}
              />
            }
            title={i18n.t("alter:panel.askTitle")}
            // Skill 안내는 실제로 고를 Skill 칩이 보일 때만 붙인다(#707: 칩이 없는데 "아래 Skill로"라고 했다).
            subtitle={`${pageDataEmptySubtitle}${
              skillChips.some((skill) => unifySkill(skill) !== "agent")
                ? i18n.t("alter:panel.skillHint")
                : ""
            }`}
          />
        )}
        {messages.map((msg, at) => (
          <Fragment key={msg.id}>
          <ChatMessageBubble
            variant={msg.role === "user" ? "own" : "other"}
            wide={!!msg.draft || !!msg.review}
            time={formatBubbleTime(msg.createdAt)}
            sender={
              <>
                {msg.role === "user" ? i18n.t("alter:panel.me") : "Alter"}
                {msg.skill ? (
                  <span
                    className={`${style.skillTag} ${skillToneClass(msg.skill)}`}
                  >
                    {msg.customSkill ? i18n.t("alter:panel.mySkillNamed", { name: msg.customSkill.name }) : skillDisplayName(msg.skill)}
                  </span>
                ) : null}
                {msg.schoolContext ? <span className={style.schoolMark} title={i18n.t("alter:panel.schoolContextTitle")}>{i18n.t("alter:panel.schoolContext")}</span> : null}
              </>
            }
          >
            {msg.role === "user" && msg.attachments?.length
              ? renderAttachmentBlock(msg.attachments)
              : null}
            {msg.role === "assistant" && msg.images?.length
              ? msg.images
                  .filter((image) => image?.url)
                  .map((image) => (
                    <GeneratedImageCard key={image.url} url={image.url} alt={image.alt || i18n.t("alter:image.generated")} />
                  ))
              : null}
            {msg.role === "assistant" &&
            !msg.images?.length &&
            msg.attachments?.some((item) => item.kind === "image" && item.previewUrl)
              ? msg.attachments
                  .filter((item) => item.kind === "image" && item.previewUrl)
                  .map((item) => (
                    <GeneratedImageCard
                      key={item.previewUrl}
                      url={item.previewUrl as string}
                      alt={item.name || i18n.t("alter:image.generated")}
                    />
                  ))
              : null}
            {msg.role === "assistant" && msg.thinking?.length ? (
              <ThinkingLine steps={msg.thinking} views={msg.stepViews} />
            ) : null}
            {msg.failure ? (
              <div className={style.failureBubble} role="alert">
                <span>{shownContent(msg)}</span>
                <button
                  type="button"
                  className={style.retryButton}
                  disabled={isWorking}
                  onClick={() => retryFailed(msg)}
                >
                  {i18n.t("alter:panel.retry")}
                </button>
              </div>
            ) : msg.content ? (
              msg.role === "assistant" ? (
                <><AlterAssistantBody content={msg.ask?.plan ? "" : withoutAskHistory(shownContent(msg))} actions={!msg.ask?.plan} /><OriginalText text={resultOriginal(msg)} /><OutcomeLine outcome={msg.outcome} cardPending={!!msg.confirmation && confirmationCardState(msg.confirmation) === "pending"} button={msg.confirmation ? runButtonName(msg.confirmation) : ""} />{msg.aiTask ? <AiTaskCard task={msg.aiTask} disabled={isWorking} onAnswer={(answer) => takeAiTaskAnswer(msg.aiTask?.messageId || msg.id, answer)} /> : null}</>
              ) : <div className={style.msgText}>{resumeLabelShown(askAnswerShown(shownContent(msg), messages[at - 1]?.ask))}</div>
            ) : null}
            {draftParts(msg).map((part) => <Fragment key={part.id}>
            <DraftCardActionsContext.Provider value={draftCardFor(part)}>
              <SkillDraftResult
                msgId={part.id}
                draft={part.draft}
                review={part.review}
                applied={appliedDraftIds.has(part.id)}
                pageContext={pageContext}
                onApply={applyDraft}
              />
            </DraftCardActionsContext.Provider>
            {msg.role === "assistant" && part.id === msg.id ? <AiTaskReviseButton draft={msg.draft} student={currentRegistration?.role === "student"} onPick={(mode) => { setAiTaskMode(mode); setComposerFocusNonce((n) => n + 1); }} /> : null}
            {(() => {
              const kind = msg.role === "assistant" ? draftDestinationKind(part.draft) : null;
              if (!kind || !part.draft || appliedDraftIds.has(part.id)) return null;
              if (canApplyHere(kind, pageContext)) return null;
              // 시·글처럼 대화에서 읽고 끝나는 결과물에는 "보드로 옮기기"를 붙이지 않는다. 보드에 올리겠다고 할 때만.
              if (kind === "document" && !wantsBoardPlacement(requestBefore(msg.id))) return null;
              return (
                <DraftDestinationRow
                  kind={kind}
                  request={requestBefore(msg.id)}
                  loadBoards={loadBoardsForDraft}
                  disabled={pendingApply?.msgId === part.id}
                  onGo={(board) => goApplyDraft(part, kind, board)}
                />
              );
            })()}
            </Fragment>)}
            {msg.role === "assistant" && msg.ask ? (
              <AskCard
                card={msg.ask}
                answered={messages.slice(messages.indexOf(msg) + 1).some((m) => m.role === "user")}
                disabled={isWorking}
                onAnswer={(text) => answerAsk(text, msg)} onAiTask={(kind) => !isWorking && void runSkill("agent", AI_TASK_NAME, { aiTask: { kind } })} onSkill={(id) => { selectSkill(id as TAlterSkillId, false); setPlanText(askedBefore(messages, msg.id)); }} onChangePlace={() => { setDraft(`${askedBefore(messages, msg.id)} (자리: )`); setComposerFocusNonce((n) => n + 1); }} // 계획 카드: 같은 처음 요청으로 요청문(서버 planAiTaskFrom), 넘김 카드: 스킬 칩
              />
            ) : null}
            {msg.role === "assistant" &&
            msg.confirmation &&
            confirmationCardState(msg.confirmation) === "pending" ? (
              // 상자 카드 대신 대화 안의 짧은 줄과 작은 버튼(피클 방식). 답 본문과 같은 문구는 다시 쓰지 않는다.
              <div className={style.inlineActions}>
                {confirmationDetails(msg.confirmation).length || msg.confirmation.choice ? (
                  // 항목 표가 있으면 글 요약 대신 표를 보인다(#706). 겹침 같은 사실은 표 아래 문단에 있다.
                  <ConfirmationDetails details={confirmationDetails(msg.confirmation)} shownText={msg.content || ""} card={msg.confirmation} />
                ) : unshownCardSummary(msg) ? (
                  <div className={style.inlineActionsText}>{unshownCardSummary(msg)}</div>
                ) : null}
                {busyConfirmIds.has(msg.confirmation.id) ? (
                  <div className={style.confirmBusy} role="status" aria-live="polite">
                    <span className={style.confirmSpinner} aria-hidden />
                    {confirmationBusyLine(msg.confirmation)}
                  </div>
                ) : null}
                {confirmErrors[msg.confirmation.id] ? (
                  <div className={style.failureBubble} role="alert">
                    {confirmErrors[msg.confirmation.id]}<OriginalText text={confirmErrorOriginals.current[msg.confirmation.id]} />
                  </div>
                ) : null}
                <div className={style.inlineButtons}>
                  <button
                    type="button"
                    className={`${style.inlinePrimary} ${confirmationIsDanger(msg.confirmation) ? style.inlinePrimaryDanger : ""}`}
                    disabled={busyConfirmIds.has(msg.confirmation.id)}
                    aria-busy={busyConfirmIds.has(msg.confirmation.id)}
                    onClick={() =>
                      void answerConfirmation(msg.id, msg.confirmation!, "proceed")
                    }
                  >
                    {busyConfirmIds.has(msg.confirmation.id)
                      ? i18n.t("alter:card.running")
                      : runButtonName(msg.confirmation)}
                  </button>
                  <button
                    type="button"
                    className={style.inlineSecondary}
                    disabled={busyConfirmIds.has(msg.confirmation.id)}
                    onClick={() =>
                      void answerConfirmation(msg.id, msg.confirmation!, "cancel")
                    }
                  >
                    {i18n.t("alter:ui.cancel")}
                  </button>
                </div>
              </div>
            ) : null}
            {msg.role === "assistant" &&
            msg.confirmation &&
            confirmationCardState(msg.confirmation) === "apply" &&
            // 초안 카드가 있으면 넣기·버리기는 카드 안에서 한다(시안 E). 카드가 없는 확인만 이 줄을 쓴다.
            !cardHostsApply(msg) &&
            appliesHere(msg) ? (
              <div className={style.inlineActions}>
                <div className={style.inlineButtons}>
                  <button type="button" className={style.inlinePrimary} onClick={() => applyFromCard(msg)}>
                    {cardApplyLabel(msg)}
                  </button>
                  <button
                    type="button"
                    className={style.inlineSecondary}
                    onClick={() =>
                      void answerConfirmation(msg.id, msg.confirmation!, "cancel")
                    }
                  >
                    {i18n.t("alter:ui.cancel")}
                  </button>
                </div>
              </div>
            ) : null}
            {msg.role === "assistant" &&
            msg.confirmation &&
            confirmationCardState(msg.confirmation) === "cancelled" ? (
              // 취소해도 무엇을 취소했는지는 남긴다(#715). 답 본문에 이미 있는 내용이면 다시 쓰지 않는다.
              <div className={style.inlineNote}>
                {msg.confirmation.replaced ? i18n.t("alter:card.replaced") : unshownCardSummary(msg) ? i18n.t("alter:card.cancelledUnapplied") : i18n.t("alter:card.cancelled")}
                <ClosedCardSummary card={msg.confirmation} summary={unshownCardSummary(msg)} />
              </div>
            ) : null}
            {msg.role === "assistant" && msg.confirmation && confirmationCardState(msg.confirmation) === "consumed" ? (
              <SaveCheckRow card={msg.confirmation} seasonId={currentSeason?._id} disabled={isWorking} onUndo={answerAsk} />
            ) : null}
            {msg.role === "assistant" &&
            msg.confirmation &&
            confirmationCardState(msg.confirmation) === "expired" ? (
              <div className={style.inlineNote}>
                {i18n.t("alter:card.expired")}
                <ClosedCardSummary card={msg.confirmation} summary={unshownCardSummary(msg)} />
              </div>
            ) : null}
            {msg.role === "assistant" && msg.scheduleProposal ? (
              <ScheduleProposalCard proposal={msg.scheduleProposal} saved={msg.scheduleSaved} dismissed={msg.scheduleDismissed} onConfirm={() => void confirmSchedule(msg.id, msg.scheduleProposal!)} onDismiss={() => dismissSchedule(msg.id, msg.scheduleProposal)} />
            ) : null}
            {msg.role === "assistant" ? (
              <AlterGuideLinks links={msg.links} />
            ) : null}
          </ChatMessageBubble>
          {/* 이 메시지를 보낼 때의 설정은 메시지 바로 아래 한 줄로 남긴다(시안 E1). */}
          {msg.role === "user" && msg.setup ? <SkillSetupCard readOnly setup={msg.setup} /> : null}
          </Fragment>
        ))}

        {inPrep && prepKind && !isWorking && planText !== null && (<>
          {planText ? <ChatMessageBubble variant="own" sender={i18n.t("alter:panel.me")}>{planText}</ChatMessageBubble> : null}
          <SkillSetupCard
            title={setupCardTitle(prepKind)}
            intro={setupCardIntro(
              prepKind,
              hasPrepResult(prepKind, messages),
              planGoName()
            )}
            parts={prepSummaryParts()}
            expanded={!prepCollapsed}
            onToggle={() => setPrepCollapsed((v) => !v)}
            primaryLabel={planGoName()}
            onStart={startSuggested}
            canStart={canStart}
            blockReason={startBlockReason(startGate)}
            onAskInstead={() => selectSkill("chat")}
            onAiTask={prepAiTask ? () => { planAiTask.current = prepAiTask; startSuggested(); planAiTask.current = null; } : undefined}
            where={[pageContext?.label, pageContext?.openSource?.label].filter(Boolean).join(" · ")} starState={starState}
            toneClassName={skillToneClass(selectedSkill)}
          >
            {prepDock}
          </SkillSetupCard>
        </>)}

        {viewWorking && steps.length > 0 && (
          // 사고 과정은 한 줄로(피클 방식). 누르면 지금까지 단계를 펼친다.
          <ChatMessageBubble variant="other" sender="Alter">
            <ThinkingLine steps={shownSteps(steps)} views={steps} live />
          </ChatMessageBubble>
        )}
        <div ref={endRef} />
      </div>

      <div className={style.skillDock}>
        <div className={style.skillDockHeader}>
          <div className={style.skillRow}>
            <ModeChip modes={skillChips.filter((s) => s === "chat" || s === "agent")} mode={selectedSkill} pressed={selectedSkill === "chat" || selectedSkill === "agent"} label={skillName} chipClass={(m, on) => `${style.skillChip} ${skillToneClass(m)} ${on ? style.active : ""}`} onPick={(m) => (selectedSkill === m ? undefined : selectSkill(m))} disabled={isWorking} />
            {skillChips.filter((s) => s !== "chat" && s !== "agent").map((skill) => (
              <button
                key={skill}
                type="button"
                className={`${style.skillChip} ${skillToneClass(skill)} ${
                  (
                    showsPrepDock(skill)
                      ? showPrep && selectedSkill === skill
                      : selectedSkill === skill && !showPrep
                  )
                    ? style.active
                    : ""
                }`}
                onClick={() => selectSkill(skill)}
                disabled={isWorking}
                title={skillChipHint(skill)}
              >
                {skillName(skill)}
              </button>
            ))}
            {customSkills.length > 0 ? (
              <select
                className={style.skillChip}
                aria-label={i18n.t("alter:panel.mySkill")}
                value={pickedCustomSkill}
                disabled={isWorking || isRefining}
                onFocus={() => void refreshCustomSkills()}
                onChange={(e) => pickCustomSkill(e.target.value)}
              >
                <option value="">{i18n.t("alter:panel.mySkill")}</option>
                {customSkills.map((row) => <option key={row._id} value={row._id}>{row.name}</option>)}
              </select>
            ) : null}
            {!aiTaskMode ? null : <AiTaskChip value={aiTaskMode} onChange={setAiTaskMode} screenSource={() => reviseFromScreen(pageContext)} pageType={pageContext?.pageType} formEditorType={pageContext?.getForm?.()?.formType} admin={["admin", "manager", "owner"].includes(currentUser?.auth || "")} student={currentRegistration?.role === "student"} disabled={isWorking} />}
          </div>
        </div>
      </div>

      <div className={style.composerWrap}>
        <AiUsageBar usage={myUsage} />
        {detachedRun ? (
          <div className={style.runElsewhere} role="status">
            <span className={style.runElsewhereText}>
              {i18n.t("alter:panel.detached", { title: detachedRun.title || i18n.t("alter:history.newChat") })}
            </span>
            <button type="button" className={style.runElsewhereBtn} onClick={returnToRunningConversation}>
              {i18n.t("alter:panel.back")}
            </button>
          </div>
        ) : null}
        <OpenTasksChip seasonId={currentSeason?._id} refreshKey={tasksRefreshKey(messages)} disabled={isWorking} onResume={resumeTask} />
        {attachmentChips}
        {(() => {
          const note = aiTaskMessageForAnswer(messages, draft) ? null : messageLengthNote(draft.length); // AI 작업 답은 한도 없이 받는 길로 간다
          return note ? (
            <div
              className={note.over ? style.lengthNoteOver : style.lengthNote}
              aria-live="polite"
            >
              {note.text}
            </div>
          ) : null;
        })()}
        <ChatInputBar
          bare composeChannel={ALTER_COMPOSE_CHANNEL}
          value={draft}
          onChange={setDraft}
          onSend={sendComposer}
          onRefine={() => {
            void refineDraftPrompt();
          }}
          refineDisabled={
            !canActivateRefinePrompt({
              usageLimitExceeded,
              isWorking,
              isRefining,
              attachUploading,
            })
          }
          refineActive={canActivateRefinePrompt({
            usageLimitExceeded,
            isWorking,
            isRefining,
            attachUploading,
          })}
          refineTitle={isRefining ? i18n.t("alter:panel.refining") : i18n.t("alter:panel.refine")}
          disabled={
            isWorking || isRefining || attachUploading || usageLimitExceeded
          }
          sendDisabled={composerNext === "none"}
          sendActive={composerNext !== "none"}
          sendTitle={i18n.t("alter:ui.send")}
          leftSlot={attachButton}
          focusNonce={composerFocusNonce}
          showTextarea // 모든 모드에서 입력란을 보인다(설정 모드 목록은 inPrep과 같아 늘 참이었다)
          centerHint={undefined}
          // 입력 칸 안내 글(placeholder)은 두지 않는다(2026-12-19 사용자 요청). 읽기 프로그램용 이름만 준다.
          inputLabel={i18n.t("alter:panel.inputLabel")}
          onPaste={handlePasteAttach}
        />
      </div>
    </>
  );

  // 전체 화면에서는 채팅처럼 왼쪽에 대화 목록, 오른쪽에 대화를 나란히 둔다.
  const panelBody = isFullscreen ? (
    <>
      <div className={style.splitRoot}>
        <div className={style.splitList}>{historyListView}</div>
        <div className={style.splitMain}>{conversationView}</div>
      </div>
      {askDialog}
    </>
  ) : (
    <>{showHistory ? historyListView : conversationView}{askDialog}</>
  );

  return (
    <ChatPanelShell
      variant={isFullscreen ? "fullscreen" : isExpanded ? "expanded" : "default"}
      tone="assistant"
      // 상단 채팅과 같은 팝업이다. 다른 곳을 누르면 닫힌다(하던 일은 닫혀도 이어지고, 다시 열면 그대로다).
      onOverlayClick={onClose}
      // 팝업(학기·사용자 자세히)이 열려 있어도 그 위에 보이고 눌린다(#965). 바깥 누름 받이도 함께 올린다.
      className={`${chatUiStyle.panelAboveDialogs}${isFullscreen ? ` ${style.panelWide}` : ""}`}
      overlayClassName={chatUiStyle.overlayAboveDialogs}
    >
      {panelBody}
    </ChatPanelShell>
  );
};

export default AlterPanel;
