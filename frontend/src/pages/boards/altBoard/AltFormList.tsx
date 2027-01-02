import i18n from "i18n";
import { useTranslation } from "react-i18next";
import UserTextTrans from "i18n/UserTextTrans";
import { formatDateTime, withSchoolZone } from "i18n/format";
import { useEffect, useMemo, useRef, useState } from "react";
import style from "./altBoard.module.scss";
import bStyle from "../boards.module.scss";
import { TAltForm } from "types/altForm";
import { AiUseTag } from "./AiUseTag";
import { TAltBoardRole, TBoard } from "types/board";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import { objectDownloadAsJson } from "functions/functions";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import useCanGuest from "components/share/useCanGuest";
import FormCardTitle from "./FormCardTitle";
import FormIcon from "./FormIcon";
import GuestLinkDialog from "./guest/GuestLinkDialog";
import Svg from "assets/svg/Svg";
import SlotMaker from "./SlotMaker";
import useEscapeLayer from "components/popup/useEscapeLayer";
import ActivityCreateMenu from "./ActivityCreateMenu";
import ActivityTemplateDialogs from "./ActivityTemplateDialogs";
import { TTemplatePeople } from "types/template";
import PendingApprovalsPanel from "./PendingApprovalsPanel";
import { FilterCollapseToggle } from "../CollapsibleFilterBar";
import { FILTER_BAR_OPEN_KEYS, useFilterBarOpen } from "../filterBarOpen";
import ActivityListFilterBar, {
  ACTIVITY_LIST_SORTS,
  TActivityListSort,
  TActivityViewCounts,
  TActivityViewFilter,
} from "./ActivityListFilterBar";
import { sortFormsForList } from "./activityListSort";
import {
  getActivityBadgeLabel,
  getActivityPeriodKind,
  getActivityStatusVisual,
  getRequiredResponseCount, isSubmittedNow,
  TActivityBadgeKind,
  TActivityLeadTone,
} from "./activityStatusVisual";
import DeadlineLabel from "./DeadlineLabel";
import { shouldShowUnsubmittedTodoForm, getEffectiveTodoCloseAtLocal } from "./weekdaySchedule";
import { templateSavedNotice } from "components/template/savedNotice";
import { getSchoolTodosCached, invalidateSchoolTodosCache, schoolTodosCacheKey, TSchoolTodoItem, useTodosVersion } from "../schoolTodosCache";
import { isFormRespondent, owesForm } from "./formAccess";
import { hasLocalComposeDraft } from "./formResponseLocalDraft";
import { withoutBoardAppActivities } from "./boardAppVisibility";
import { confirmQuizPublish } from "./confirmQuizPublish";

const formMatchesKeyword = (form: TAltForm, keyword: string) => {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return true;
  return (
    (form.title || "").toLowerCase().includes(kw) ||
    (form.description || "").toLowerCase().includes(kw)
  );
};

type Props = {
  board: TBoard;
  forms: TAltForm[];
  isLoading: boolean;
  loadFailed?: boolean; // 활동 목록을 불러오지 못함(#2636)
  /** null이면 Alt Board 멤버가 아님 — 목록·통계 비표시 */
  myRole: TAltBoardRole | null;
  canManage: boolean;
  canDeleteAnyRow?: boolean;
  /** 양식 빌더 열기 가능 여부 */
  canModifyForm: (form: TAltForm) => boolean;
  onFormClick: (form: TAltForm) => void;
  onRespondForm: (formId: string) => void;
  onViewDrafts?: (formId: string) => void;
  onViewMyResponses?: (formId: string) => void;
  onOpenSheet?: (formId: string) => void;
  onCreateForm: () => void;
  onRefresh: () => void;
  onCopyFormLink?: (formId: string) => void;
  /** 템플릿을 적용해 비공개 활동이 생겼다(#2786). people.missing은 되살리지 못한 결재자·회람 대상 자리 수 */
  onTemplateApplied?: (form: TAltForm, people?: TTemplatePeople) => void;
  /** 한 줄 알림(템플릿으로 저장함) */
  onNotice?: (message: string) => void;
  /** 알림 딥링크: 승인 대기 행 자동 열기 */
  openApprovalRowId?: string | null;
  /** 승인 대기 건수 변경 시 탭 뱃지 동기화 */
  onPendingApprovalCountChange?: (count: number) => void;
  /** 채점 대기(양식 집계) 건수 변경 시 탭 뱃지 동기화 */
  onGradeTodoCountChange?: (count: number) => void;
};

const formMatchesStatus = (
  form: TAltForm,
  statusFilter: Exclude<TActivityViewFilter, "" | "todo">
) => {
  if (statusFilter === "draft") return !!form.isDraft;
  if (statusFilter === "direct")
    return !form.isDraft && !!form.settings.directInputMode;
  if (form.isDraft) return false;
  if (form.settings.directInputMode) return false;
  const period = getActivityPeriodKind(form);
  if (statusFilter === "closed") return period === "closed";
  if (statusFilter === "scheduled") return period === "scheduled";
  if (statusFilter === "submitted")
    return period === "open" && isSubmittedNow(form);
  if (statusFilter === "open")
    return period === "open" && !isSubmittedNow(form);
  return true;
};

const ACTIVITY_LIST_SORT_KEY = "activityListSort";
const readStoredActivityListSort = (): TActivityListSort => {
  try {
    const stored = localStorage.getItem(
      ACTIVITY_LIST_SORT_KEY
    ) as TActivityListSort;
    return ACTIVITY_LIST_SORTS.includes(stored) ? stored : "default";
  } catch {
    return "default";
  }
};

const LEAD_TONE_CLASS: Record<TActivityLeadTone, string> = {
  draft: style.formCardLeadIconDraft,
  pending: style.formCardLeadIconPending,
  submitted: style.formCardLeadIconSubmitted,
  closed: style.formCardLeadIconClosed,
  scheduled: style.formCardLeadIconScheduled,
  info: style.formCardLeadIconInfo,
  warning: style.formCardLeadIconWarning,
};

const BADGE_KIND_CLASS: Record<TActivityBadgeKind, string> = {
  draft: style.badgeDraft,
  direct: style.badgeDirect,
  closed: style.badgeClosed,
  scheduled: style.badgeScheduled,
  submitted: style.badgeSubmitted,
  pending: style.badgePending,
  optional: style.badgeOptional,
};

const AltFormList = ({
  board,
  forms,
  isLoading,
  loadFailed,
  myRole,
  canManage,
  canDeleteAnyRow = false,
  canModifyForm,
  onFormClick,
  onRespondForm,
  onViewDrafts,
  onViewMyResponses,
  onOpenSheet,
  onCreateForm,
  onRefresh,
  onCopyFormLink,
  onTemplateApplied,
  onNotice,
  openApprovalRowId,
  onPendingApprovalCountChange,
  onGradeTodoCountChange,
}: Props) => {
  const { t } = useTranslation("boards");
  const { AltFormAPI, AltFormFavoriteAPI, AltSheetRowAPI } = useAPIv2();
  const { currentUser, currentSchool, currentRegistration, currentSeason } =
    useAuth();

  // 계정 없이 내는 링크 창을 연 활동
  const canGuest = useCanGuest();
  const [guestFormId, setGuestFormId] = useState<string | null>(null);
  const [comboForm, setComboForm] = useState<TAltForm | null>(null);
  const [deleteForm, setDeleteForm] = useState<TAltForm | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionMenu, setActionMenu] = useState<string | null>(null);
  useEscapeLayer(() => setActionMenu(null), actionMenu !== null);
  const [approvalsSettled, setApprovalsSettled] = useState(false);
  const [activityKeyword, setActivityKeyword] = useState("");
  const { open: filterBarOpen, onToggle: toggleFilterBar } = useFilterBarOpen(
    FILTER_BAR_OPEN_KEYS.activity
  );
  /** 새 디자인 스타일: 검색·필터를 늘 한 줄로 펼치고, 지난 활동을 따로 묶는다 */
  const isModernStyle = useTheme().designStyle === "modern";
  const showFilterBar = isModernStyle || filterBarOpen;
  const [viewFilter, setViewFilter] = useState<TActivityViewFilter>("");
  const [activityListSort, setActivityListSort] = useState<TActivityListSort>(
    readStoredActivityListSort
  );
  const [pinOverrides, setPinOverrides] = useState<Record<string, boolean>>(
    {}
  );
  const [approvalTodoCounts, setApprovalTodoCounts] = useState({
    approve: 0,
    outgoing: 0,
  });
  const [gradeTodos, setGradeTodos] = useState<TSchoolTodoItem[]>([]);
  const importRef = useRef<HTMLInputElement>(null);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [templateSource, setTemplateSource] = useState<TAltForm | null>(null);

  const currentSeasonId =
    currentRegistration?.season || currentSeason?._id || undefined;
  const todosVersion = useTodosVersion();

  useEffect(() => {
    setApprovalsSettled(false);
    setPinOverrides({});
  }, [board._id]);

  // 채점 대기(학교 할 일과 동일 소스) — 이 보드분만 표시
  useEffect(() => {
    if (!currentSchool?._id) {
      setGradeTodos([]);
      onGradeTodoCountChange?.(0);
      return;
    }
    let cancelled = false;
    const key = schoolTodosCacheKey(currentSchool._id, currentSeasonId);
    invalidateSchoolTodosCache(key); // 보드 진입 때 새로. 그 뒤 승인·채점은 todosChanged가 알린다(#2663)
    getSchoolTodosCached(key, () =>
      AltSheetRowAPI.RAltSheetRowSchoolTodos({
        query: {
          school: currentSchool._id,
          ...(currentSeasonId ? { season: currentSeasonId } : {}),
        },
      })
    )
      .then(({ items }) => {
        if (cancelled) return;
        const grades = (items || []).filter(
          (item) =>
            item.kind === "grade" && String(item.boardId) === String(board._id)
        );
        setGradeTodos(grades);
        onGradeTodoCountChange?.(grades.length);
      })
      .catch(() => {
        if (!cancelled) {
          setGradeTodos([]);
          onGradeTodoCountChange?.(0);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [board._id, currentSchool?._id, currentSeasonId, todosVersion]);

  const schoolRole = currentRegistration?.role || null;
  /** 보드 구성원이 아닌 학교 관리자도 관리하러 연다. 응답할 사람인지는 여전히 myRole로 본다(서버 services/altForms.js isFormStaff). */
  const canOpen = !!myRole || canManage;

  const listedForms = useMemo(
    () =>
      withoutBoardAppActivities(forms).map((f) => ({
        ...f,
        myRespondent: owesForm(
          f,
          currentUser,
          myRole,
          schoolRole,
          board.school || board.schoolId
        ),
      })),
    [forms, currentUser, myRole, schoolRole]
  );

  /** 제출형 활동 (통계·정렬용) */
  const submitForms = useMemo(() => {
    if (!canOpen) return [];
    return listedForms.filter((f) => !f.settings.directInputMode);
  }, [listedForms, canOpen]);

  /** 할 일: 필수·진행 중·미제출 (요일마다면 회차 창·당일 미제출) */
  const todoUnsubmitted = useMemo(() => {
    const now = new Date();
    return listedForms.filter((f) => shouldShowUnsubmittedTodoForm(f, now));
  }, [listedForms]);

  const todoUnsubmittedIds = useMemo(
    () => new Set(todoUnsubmitted.map((f) => f._id)),
    [todoUnsubmitted]
  );

  /** 활동 목록: 할 일(미제출) 제외. 제출 권한만 있으면 마감도 제외(열람 가능한 기록은 유지) */
  const activityForms = useMemo(() => {
    if (!canOpen) return [];
    return (canManage ? listedForms : submitForms).filter((f) => {
      if (todoUnsubmittedIds.has(f._id)) return false;
      if (!canManage && getActivityPeriodKind(f) === "closed") {
        const canViewSheet =
          !!f.settings.shareResponses || !!f.settings.showOwnResponse;
        if (!canViewSheet) return false;
      }
      return true;
    });
  }, [listedForms, canOpen, canManage, submitForms, todoUnsubmittedIds]);

  const keywordTodoUnsubmitted = useMemo(
    () =>
      todoUnsubmitted.filter((f) => formMatchesKeyword(f, activityKeyword)),
    [todoUnsubmitted, activityKeyword]
  );

  const keywordGradeTodos = useMemo(() => {
    const kw = activityKeyword.trim().toLowerCase();
    if (!kw) return gradeTodos;
    return gradeTodos.filter((item) =>
      (item.formTitle || "").toLowerCase().includes(kw)
    );
  }, [gradeTodos, activityKeyword]);

  const keywordActivityForms = useMemo(
    () =>
      activityForms.filter((f) => formMatchesKeyword(f, activityKeyword)),
    [activityForms, activityKeyword]
  );

  const showTodos = viewFilter === "" || viewFilter === "todo";
  const showActivity = viewFilter === "" || viewFilter !== "todo";

  const filteredTodoUnsubmitted = useMemo(() => {
    if (!showTodos) return [];
    return keywordTodoUnsubmitted;
  }, [showTodos, keywordTodoUnsubmitted]);

  const filteredGradeTodos = useMemo(() => {
    if (!showTodos) return [];
    return keywordGradeTodos;
  }, [showTodos, keywordGradeTodos]);

  const filteredActivityForms = useMemo(() => {
    if (!showActivity) return [];
    if (!viewFilter) return keywordActivityForms;
    return keywordActivityForms.filter((f) =>
      formMatchesStatus(f, viewFilter)
    );
  }, [showActivity, viewFilter, keywordActivityForms]);

  const pinnedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const f of forms) {
      const overridden = pinOverrides[f._id];
      if (overridden !== undefined ? overridden : !!f.isFavorited) {
        ids.add(f._id);
      }
    }
    return ids;
  }, [forms, pinOverrides]);

  const sortedActivityForms = useMemo(
    () =>
      sortFormsForList(filteredActivityForms, activityListSort, pinnedIds),
    [filteredActivityForms, activityListSort, pinnedIds]
  );

  const pinnedActivityForms = useMemo(
    () => sortedActivityForms.filter((f) => pinnedIds.has(f._id)),
    [sortedActivityForms, pinnedIds]
  );
  const unpinnedActivityForms = useMemo(
    () => sortedActivityForms.filter((f) => !pinnedIds.has(f._id)),
    [sortedActivityForms, pinnedIds]
  );

  /** 새 디자인 스타일에서만: 고정하지 않은 활동을 지금(진행·예정·임시) / 마감으로 나눔 */
  const unpinnedGroups = useMemo(() => {
    if (!isModernStyle) return null;
    const current: TAltForm[] = [];
    const past: TAltForm[] = [];
    for (const f of unpinnedActivityForms) {
      if (!f.isDraft && getActivityPeriodKind(f) === "closed") past.push(f);
      else current.push(f);
    }
    return { current, past };
  }, [isModernStyle, unpinnedActivityForms]);

  const handleActivityListSortChange = (value: TActivityListSort) => {
    setActivityListSort(value);
    try {
      localStorage.setItem(ACTIVITY_LIST_SORT_KEY, value);
    } catch {
      // ignore quota / private mode
    }
  };

  const viewCounts: TActivityViewCounts = useMemo(() => {
    const statusKeys = [
      "open",
      "submitted",
      "closed",
      "scheduled",
      "draft",
      "direct",
    ] as const;
    const counts = {
      todo:
        approvalTodoCounts.approve +
        approvalTodoCounts.outgoing +
        keywordGradeTodos.length +
        keywordTodoUnsubmitted.length,
      open: 0,
      submitted: 0,
      closed: 0,
      scheduled: 0,
      draft: 0,
      direct: 0,
    };
    for (const f of keywordActivityForms) {
      for (const key of statusKeys) {
        if (formMatchesStatus(f, key)) counts[key] += 1;
      }
    }
    return counts;
  }, [
    approvalTodoCounts,
    keywordGradeTodos.length,
    keywordTodoUnsubmitted.length,
    keywordActivityForms,
  ]);

  const hasActivityFilters = !!activityKeyword.trim() || !!viewFilter;
  /** 모두 위의 「할 일」에만 있다. 같은 보드에 활동이 있는데 「활동 0」「활동이 없습니다」라고 하지 않는다 */
  const onlyTodos =
    !hasActivityFilters && !loadFailed && filteredActivityForms.length === 0 && todoUnsubmitted.length > 0;

  const clearActivityFilters = () => {
    setActivityKeyword("");
    setViewFilter("");
  };

  const submitStats = useMemo(() => {
    let done = 0;
    let scheduled = 0;
    let closed = 0;
    for (const f of submitForms) {
      if (f.isDraft) continue;
      const period = getActivityPeriodKind(f);
      if (period === "closed") {
        if (canManage) closed += 1;
      } else if (period === "scheduled") scheduled += 1;
      else if (f.settings?.requiredMode !== true) {
        if (isSubmittedNow(f)) done += 1;
      } else if (isSubmittedNow(f)) done += 1;
      // 미제출(필수·진행 중)은 할 일 섹션에만
    }
    return {
      done,
      scheduled,
      closed,
    };
  }, [submitForms, canManage]);

  const manageStats = useMemo(() => {
    if (!canManage) return null;
    let responseSum = 0;
    for (const f of listedForms) {
      responseSum += f.responseCount ?? 0;
    }
    return {
      total: listedForms.length,
      responseSum,
    };
  }, [canManage, listedForms]);

  if (isLoading) return null;

  if (!canOpen) {
    return (
      <div className={style.emptyState}>
        {t("activity.noAccess")}
      </div>
    );
  }

  const handleExport = async (formId: string) => {
    try {
      const { formData } = await AltFormAPI.ExportAltForm({ params: { _id: formId } });
      objectDownloadAsJson(formData);
    } catch (err) {
      ALERT_ERROR(err);
    }
    setActionMenu(null);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const formData = JSON.parse(text);
      await AltFormAPI.ImportAltForm({
        data: {
          board: board._id,
          formData,
          ...(currentSeasonId ? { season: currentSeasonId } : {}),
        },
      });
      onRefresh();
    } catch (err) {
      ALERT_ERROR(err);
    }
    if (importRef.current) importRef.current.value = "";
  };

  const handleDuplicate = async (formId: string) => {
    try {
      await AltFormAPI.DuplicateAltForm({
        params: { _id: formId },
        ...(currentSeasonId ? { data: { season: currentSeasonId } } : {}),
      });
      onRefresh();
    } catch (err) {
      ALERT_ERROR(err);
    }
    setActionMenu(null);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteForm) return;
    setIsDeleting(true);
    try {
      await AltFormAPI.DAltForm({ params: { _id: deleteForm._id } });
      setDeleteForm(null);
      onRefresh();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleTogglePin = async (form: TAltForm) => {
    const schoolId = board.school || currentSchool?._id;
    if (!schoolId) return;
    const next = !pinnedIds.has(form._id);
    try {
      if (next) {
        await AltFormFavoriteAPI.CAltFormFavorite({
          data: {
            form: form._id,
            board: board._id,
            school: schoolId,
          },
        });
      } else {
        await AltFormFavoriteAPI.DAltFormFavoriteByForm({
          params: { formId: form._id },
        });
      }
      setPinOverrides((prev) => ({ ...prev, [form._id]: next }));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const hasPreRegFields = (form: TAltForm) =>
    form.fields.filter(
      (f) =>
        f.duplicateCheck?.enabled &&
        f.duplicateCheck.mode === "preRegistration"
    ).length >= 1;

  const renderSubmitBadge = (form: TAltForm) => {
    const label = getActivityBadgeLabel(form);
    if (!label) return null;
    const { badgeKind } = getActivityStatusVisual(form);
    return (
      <span className={`${style.formCardBadge} ${BADGE_KIND_CLASS[badgeKind]}`}>
        {label}
      </span>
    );
  };

  const renderActivityCard = (form: TAltForm) => {
    const period = getActivityPeriodKind(form);
    const isDirect = !!form.settings.directInputMode;
    const canEditForm = canModifyForm(form);
    const hasDrafts =
      (form.myDraftCount ?? 0) > 0 ||
      !!(currentUser?._id && hasLocalComposeDraft(currentUser._id, form._id));
    const hasSubmitted =
      !!form.mySubmitted && form.settings.showOwnResponse !== false;
    const showMyResponses = !isDirect && form.settings.showOwnResponse !== false && (hasSubmitted || (form.myResponseCount ?? 0) > 0) && !!onViewMyResponses; // 목표 횟수 전에도 낸 응답은 본다(#2632)
    // 다 낸 활동에는 쓰는 단추와 「작성 중」을 두지 않는다. 낸 응답은 「내 응답 보기」에서 보고 고친다.
    const isDone = showMyResponses && hasSubmitted && !form.myRejected && !(form.settings.allowMultipleResponses && getRequiredResponseCount(form) == null);
    const showRespond = !form.isDraft && !isDirect && isFormRespondent(form, currentUser, myRole, schoolRole, board.school || board.schoolId) && !isDone;
    const showSheet = !!onOpenSheet;
    const statusVisual = getActivityStatusVisual(form);
    const pinned = pinnedIds.has(form._id);

    return (
      <div
        key={form._id}
        className={`${style.formCard} ${
          actionMenu === form._id ? style.formCardMenuOpen : ""
        } ${pinned ? bStyle.boardFormCardPinned : ""}`}
      >
        <div className={style.formCardMain}>
          <div
            className={`${style.formCardLeadIcon} ${
              LEAD_TONE_CLASS[statusVisual.leadTone]
            }`}
            aria-hidden
          >
            <Svg type={statusVisual.icon} width="20px" height="20px" />
          </div>
          <div className={style.formCardLeft}>
            <FormCardTitle title={form.title} actions={[form.myRejected && showMyResponses && (() => onViewMyResponses?.(form._id)), showRespond && (() => onRespondForm(form._id)), showMyResponses && (() => onViewMyResponses?.(form._id)), form.isDraft && canEditForm && (() => onFormClick(form)), showSheet && (() => onOpenSheet?.(form._id))]} />
            <div className={style.formCardMeta}>
              {form.settings.quizMode && (
                <span
                  className={`${style.formCardBadge} ${style.formCardTypeQuiz}`}
                >
                  {t("activity.typeQuiz")}
                </span>
              )}
              {form.settings.assessmentMode && (
                <span
                  className={`${style.formCardBadge} ${style.formCardTypeAssessment}`}
                >
                  {t("activity.typeAssessment")}
                </span>
              )}
              <AiUseTag use={form.settings?.aiUse} />
              {renderSubmitBadge(form)}
              {hasDrafts && !isDone && period === "open" && !isDirect && (
                onViewDrafts ? (
                  <button
                    type="button"
                    className={`${style.formCardHint} ${style.formCardHintBtn}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewDrafts(form._id);
                    }}
                  >
                    {t("activity.writing")}
                  </button>
                ) : (
                  <span className={style.formCardHint}>{t("activity.writing")}</span>
                )
              )}
              {form.settings.openAt && period === "scheduled" && (
                <span>
                  {t("activity.startsAt", {
                    time: withSchoolZone(formatDateTime(form.settings.openAt), form.settings.openAt),
                  })}
                </span>
              )}
              {/* 이번 회차를 냈으면 남은 시간을 띄우지 않는다(#2632) */}
              {!form.submittedCurrentOccurrence && <DeadlineLabel closeAt={getEffectiveTodoCloseAtLocal(form)} />}
              {canManage && !form.isDraft && (
                <span
                  className={`${style.formCardResponseCount} ${style.modernOnly}`}
                >
                  {t("activity.responses")} <strong>{form.responseCount ?? 0}</strong>
                </span>
              )}
              {form.counterFull && period === "open" ? (
                <span className={style.formCardHint}>{t("activity.full")}</span>
              ) : form.mySubmitted && form.settings.allowMultipleResponses && getRequiredResponseCount(form) == null && period === "open" && !isDirect && (
                <span className={style.formCardHint}>{t("activity.canSubmitMore")}</span>
              )}
            </div>
          </div>
        </div>
        <div className={style.formCardRight} style={{ position: "relative" }}>
          <button
            type="button"
            className={`${style.formCardIconBtn} ${
              pinned ? bStyle.pinIconActive : ""
            }`}
            onClick={(e) => {
              e.stopPropagation();
              handleTogglePin(form);
            }}
            title={pinned ? t("list.unpin") : t("list.pin")}
            aria-label={pinned ? t("list.unpin") : t("list.pin")}
            aria-pressed={pinned}
          >
            <Svg type="pin" width="16px" height="16px" />
          </button>
          {showRespond && (
            <button
              type="button"
              className={style.formCardIconBtn}
              title={t("activity.respond")}
              onClick={() => onRespondForm(form._id)}
            >
              <Svg type="write" width="20px" height="20px" />
            </button>
          )}
          {showMyResponses && (
            <button
              type="button"
              className={style.formCardIconBtn}
              title={t("activity.viewMine")}
              onClick={() => onViewMyResponses?.(form._id)}
            >
              <Svg type="menuBook" width="20px" height="20px" />
            </button>
          )}
          {canEditForm && (
            <button
              type="button"
              className={style.formCardIconBtn}
              title={t("activity.edit")}
              onClick={() => onFormClick(form)}
            >
              <Svg type="settings" width="20px" height="20px" />
            </button>
          )}
          {showSheet && (
            <button
              type="button"
              className={style.formCardIconBtn}
              title={t("activity.records")}
              aria-label={
                (form.unreadResponseCount ?? 0) > 0
                  ? t("activity.recordsUnread", {
                      count: form.unreadResponseCount,
                    })
                  : t("activity.records")
              }
              onClick={() => onOpenSheet!(form._id)}
            >
              <Svg type="table" width="20px" height="20px" />
              {canManage && (form.unreadResponseCount ?? 0) > 0 && (
                <span className={style.formCardIconUnreadBadge}>
                  {(form.unreadResponseCount ?? 0) > 99
                    ? "99+"
                    : form.unreadResponseCount}
                </span>
              )}
            </button>
          )}
          {canManage && (
            <div style={{ position: "relative" }}>
              <button
                type="button"
                className={style.formCardIconBtn}
                title={t("activity.more")}
                aria-expanded={actionMenu === form._id}
                onClick={() => {
                  setActionMenu(actionMenu === form._id ? null : form._id);
                }}
              >
                <Svg type="verticalDots" width="20px" height="20px" />
              </button>
              {actionMenu === form._id && (
                <div className={style.formActionMenu}>
                  {onCopyFormLink && (
                    <button
                      type="button"
                      className={style.formActionItem}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyFormLink(form._id);
                        setActionMenu(null);
                      }}
                    >
                      <Svg type="link" width="16px" height="16px" />
                      {t("activity.copyLink")}
                    </button>
                  )}
                  {canGuest && canEditForm && !form.isDraft && !form.settings?.directInputMode && (
                    <button
                      type="button"
                      className={style.formActionItem}
                      onClick={(e) => {
                        e.stopPropagation();
                        setGuestFormId(form._id);
                        setActionMenu(null);
                      }}
                    >
                      <FormIcon name="ios_share" size={16} />
                      {i18n.t("forms:guest.title")}
                    </button>
                  )}
                  <button
                    type="button"
                    className={style.formActionItem}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleExport(form._id);
                    }}
                  >
                    <Svg type="download" width="16px" height="16px" />
                    {t("activity.download")}
                  </button>
                  <button
                    type="button"
                    className={style.formActionItem}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDuplicate(form._id);
                    }}
                  >
                    <Svg type="copy" width="16px" height="16px" />
                    {t("activity.duplicate")}
                  </button>
                  {canEditForm && (
                    <button
                      type="button"
                      className={style.formActionItem}
                      onClick={(e) => {
                        e.stopPropagation();
                        setTemplateSource(form);
                        setActionMenu(null);
                      }}
                    >
                      <Svg type="article" width="16px" height="16px" />
                      {t("activity.saveAsTemplate")}
                    </button>
                  )}
                  {hasPreRegFields(form) && (
                    <button
                      type="button"
                      className={style.formActionItem}
                      onClick={(e) => {
                        e.stopPropagation();
                        setComboForm(form);
                        setActionMenu(null);
                      }}
                    >
                      <Svg type="grid" width="16px" height="16px" />
                      {t("activity.combos")}
                    </button>
                  )}
                  {form.isDraft ? (
                    <>
                      <button
                        type="button"
                        className={style.formActionItem}
                        onClick={async (e) => {
                          e.stopPropagation();
                          setActionMenu(null);
                          if (!confirmQuizPublish(form)) return;
                          try {
                            await AltFormAPI.UAltForm({
                              params: { _id: form._id },
                              data: { isDraft: false },
                            });
                            onRefresh();
                          } catch (err) {
                            ALERT_ERROR(err);
                          }
                        }}
                      >
                        <Svg type="unarchive" width="16px" height="16px" />
                        {t("activity.publish")}
                      </button>
                      <button
                        type="button"
                        className={`${style.formActionItem} ${style.formActionItemDanger}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteForm(form);
                          setActionMenu(null);
                        }}
                      >
                        <Svg type="trash" width="16px" height="16px" />
                        {t("activity.delete")}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={style.formActionItem}
                      onClick={async (e) => {
                        e.stopPropagation();
                        setActionMenu(null);
                        try {
                          await AltFormAPI.UAltForm({
                            params: { _id: form._id },
                            data: { isDraft: true },
                          });
                          onRefresh();
                        } catch (err) {
                          ALERT_ERROR(err);
                        }
                      }}
                    >
                      <Svg type="archive" width="16px" height="16px" />
                      {t("activity.unpublish")}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={style.formList}>
      <PendingApprovalsPanel
        boardId={board._id}
        canDeleteAnyRow={canDeleteAnyRow}
        openRowId={openApprovalRowId}
        onSettled={() => setApprovalsSettled(true)}
        onCountChange={onPendingApprovalCountChange}
        keyword={activityKeyword}
        hidden={!showTodos}
        onVisibleTodoCounts={setApprovalTodoCounts}
        gradeCount={filteredGradeTodos.length}
        gradeCards={filteredGradeTodos.map((item) => {
          const pending =
            item.pendingCount ??
            (item.progress ? Number(item.progress) : 0);
          return (
            <div
              key={`grade_${item.formId}`}
              className={`${style.formCard} ${style.formCardInteractive}`}
              title={t("todo.grade")}
              onClick={() => onOpenSheet?.(item.formId)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenSheet?.(item.formId);
                }
              }}
            >
              <div className={style.formCardMain}>
                <div
                  className={`${style.formCardLeadIcon} ${style.formCardLeadIconWarning}`}
                  aria-hidden
                >
                  <Svg type="edit" width="20px" height="20px" />
                </div>
                <div className={style.formCardLeft}>
                  <div className={style.formCardTitle}>{item.formTitle}</div>
                  <div className={style.formCardMeta}>
                    <span
                      className={`${style.formCardBadge} ${style.formCardTypeAssessment}`}
                    >
                      {t("activity.typeAssessment")}
                    </span>
                    <span
                      className={`${style.formCardBadge} ${style.badgePending}`}
                    >
                      {pending > 0
                        ? t("todo.gradePendingCount", { count: pending })
                        : t("todo.gradePending")}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        unsubmittedCount={filteredTodoUnsubmitted.length}
        unsubmittedCards={filteredTodoUnsubmitted.map(renderActivityCard)}
        onOpenHandled={() => {
          // URL에서 approval 파라미터만 제거 (탭·해시 유지)
          if (typeof window === "undefined") return;
          const url = new URL(window.location.href);
          if (!url.searchParams.has("approval")) return;
          url.searchParams.delete("approval");
          window.history.replaceState(
            null,
            "",
            url.pathname + url.search + url.hash
          );
        }}
      />
      {!approvalsSettled ? (
        <div className={style.emptyState}>{t("activity.loading")}</div>
      ) : onlyTodos && !canManage ? null : (
      // 「할 일」 칩을 골라도 활동 칸(검색·칩·정렬)은 남겨 다른 칩으로 돌아갈 수 있게 한다.
      // 목록만 숨긴다.
      <section className={style.formSectionPanel}>
        <div className={style.formSectionHeaderStatic}>
          <div className={style.formSectionHeaderMain}>
            <h3 className={style.formSectionTitle}>{t("activity.title")}</h3>
            {!onlyTodos && <span className={style.formSectionCount}>{filteredActivityForms.length}</span>}
          </div>
          {!isModernStyle && (
            <div className={style.formSectionStats}>
              <span>
                {t("activity.stat.done")} <strong>{submitStats.done}</strong>
              </span>
              {submitStats.scheduled > 0 && (
                <span>
                  {t("activity.stat.scheduled")} <strong>{submitStats.scheduled}</strong>
                </span>
              )}
              {canManage && submitStats.closed > 0 && (
                <span>
                  {t("activity.stat.closed")} <strong>{submitStats.closed}</strong>
                </span>
              )}
              {manageStats && (
                <span>
                  {t("activity.stat.total")} <strong>{manageStats.responseSum}</strong>
                </span>
              )}
            </div>
          )}
          <div className={style.formListToolbar}>
            {!isModernStyle && (
              <FilterCollapseToggle
                open={filterBarOpen}
                onToggle={toggleFilterBar}
                className={style.formCardIconBtn}
                activeClassName={style.formCardIconBtnActive}
                iconSize="20px"
              />
            )}
            {canManage && (
              <>
                {/* 새로 만들기·템플릿·파일(JSON)로 만들기를 한 단추의 메뉴로 묶는다 */}
                <ActivityCreateMenu
                  onCreateNew={onCreateForm}
                  onPickTemplate={() => setTemplatePickerOpen(true)}
                  onPickFile={() => importRef.current?.click()}
                />
                <input
                  ref={importRef}
                  type="file"
                  accept=".json"
                  style={{ display: "none" }}
                  onChange={handleImport}
                />
              </>
            )}
          </div>
        </div>
        {!onlyTodos && <div className={style.formSectionBody}>
          <ActivityListFilterBar
            keyword={activityKeyword}
            onKeywordChange={setActivityKeyword}
            sortBy={activityListSort}
            onSortByChange={handleActivityListSortChange}
            viewFilter={viewFilter}
            onViewFilterChange={setViewFilter}
            counts={viewCounts}
            onClear={clearActivityFilters}
            open={showFilterBar}
          />
          {!showActivity ? null : loadFailed && filteredActivityForms.length === 0 ? (
            <div className={style.emptyState}>{t("activity.loadFailed")} <button type="button" className={style.formCardIconBtn} onClick={onRefresh}>{t("activity.retry")}</button></div>
          ) : filteredActivityForms.length === 0 ? (
            <div className={style.emptyState}>
              {hasActivityFilters ? t("activity.emptyFiltered") : t("activity.empty")}
            </div>
          ) : (
            <div className={style.formCardList}>
              {pinnedActivityForms.length > 0 && (
                <div className={bStyle.boardListSection}>
                  <div
                    className={bStyle.boardListSectionHeader}
                    role="heading"
                    aria-level={4}
                  >
                    <span
                      className={bStyle.boardListSectionHeaderPin}
                      aria-hidden
                    >
                      <Svg type="pin" width="12px" height="12px" />
                    </span>
                    {t("list.pinned", { count: pinnedActivityForms.length })}
                  </div>
                  {pinnedActivityForms.map(renderActivityCard)}
                </div>
              )}
              {unpinnedGroups &&
                (
                  [
                    [t("activity.groupCurrent"), unpinnedGroups.current],
                    [t("activity.groupPast"), unpinnedGroups.past],
                  ] as const
                ).map(([label, group]) =>
                  group.length > 0 ? (
                    <div key={label} className={bStyle.boardListSection}>
                      {(pinnedActivityForms.length > 0 ||
                        unpinnedGroups.past.length > 0) && (
                        <div
                          className={bStyle.boardListSectionHeader}
                          role="heading"
                          aria-level={4}
                        >
                          {label} · {group.length}
                        </div>
                      )}
                      {group.map(renderActivityCard)}
                    </div>
                  ) : null
                )}
              {!unpinnedGroups && unpinnedActivityForms.length > 0 && (
                <div className={bStyle.boardListSection}>
                  {pinnedActivityForms.length > 0 && (
                    <div
                      className={bStyle.boardListSectionHeader}
                      role="heading"
                      aria-level={4}
                    >
                      {t("list.all", { count: unpinnedActivityForms.length })}
                    </div>
                  )}
                  {unpinnedActivityForms.map(renderActivityCard)}
                </div>
              )}
            </div>
          )}
        </div>}
      </section>
      )}

      {guestFormId && <GuestLinkDialog formId={guestFormId} onClose={() => setGuestFormId(null)} />}
      {comboForm && (
        <SlotMaker
          form={comboForm}
          onClose={() => setComboForm(null)}
          onMade={onRefresh}
        />
      )}

      <ActivityTemplateDialogs
        boardId={board._id}
        activities={forms}
        seasonId={currentSeasonId}
        pickerOpen={templatePickerOpen}
        onClosePicker={() => setTemplatePickerOpen(false)}
        saveSource={templateSource}
        onCloseSave={() => setTemplateSource(null)}
        onApplied={(form, people) => (onTemplateApplied ? onTemplateApplied(form, people) : onRefresh())}
        onRefresh={onRefresh}
        onSaved={(_, left) => onNotice?.(templateSavedNotice(left))}
      />

      {deleteForm && (
        <Popup
          title={t("activity.deleteTitle")}
          setState={(v: boolean) => {
            if (!v && !isDeleting) setDeleteForm(null);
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
                onClick={() => setDeleteForm(null)}
                disabled={isDeleting}
              >
                {t("activity.cancel")}
              </Button>
              <Button
                type="ghost"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                style={{ color: "var(--status-error-text)" }}
              >
                {isDeleting ? t("activity.deleting") : t("activity.delete")}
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
                color: "var(--status-error-text)",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {t("activity.deleteWarning")}
            </div>
            <UserTextTrans
              t={t}
              i18nKey="activity.deleteConfirm"
              values={{ title: deleteForm.title }}
              components={{ b: <strong /> }}
            />
            <br />
            <span style={{ color: "var(--text-color-2)", fontSize: 13 }}>
              {t("activity.deleteNote")}
            </span>
          </div>
        </Popup>
      )}
    </div>
  );
};

export default AltFormList;
