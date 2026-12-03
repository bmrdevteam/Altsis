import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import style from "./altBoard.module.scss";
import { TAltForm } from "types/altForm";
import { TAltBoardRole, TBoard } from "types/board";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAuth } from "contexts/authContext";
import { objectDownloadAsJson } from "functions/functions";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import CombinationGenerator from "./CombinationGenerator";
import PendingApprovalsPanel from "./PendingApprovalsPanel";
import NowCard from "./NowCard";
import {
  TActivityListSort,
  TActivityViewCounts,
  TActivityViewFilter,
} from "./ActivityListFilterBar";
import { sortFormsForList } from "./activityListSort";
import {
  getActivityPeriodKind,
  getRequiredResponseCount,
} from "./activityStatusVisual";
import { shouldShowUnsubmittedTodoForm, getEffectiveTodoCloseAtLocal } from "./weekdaySchedule";
import {
  getSchoolTodosCached,
  invalidateSchoolTodosCache,
  schoolTodosCacheKey,
  TSchoolTodoItem,
} from "../schoolTodosCache";
import { isFormRespondent } from "./formAccess";
import { hasLocalComposeDraft } from "./formResponseLocalDraft";
import {
  activityFace,
  activityStatusFace,
  deadlineChip,
  formatActivityWhen,
  formatUpdatedDay,
  submissionProgress,
} from "./activityFace";
import { ActivityGlyph } from "./activityGlyph";

const APP_EXAMPLES = [
  { label: "독서 기록장", prompt: "학생들이 읽은 책 제목, 쓴 사람, 느낀 점을 남기는 독서 기록장" },
  { label: "퀴즈", prompt: "수업 내용을 확인하는 객관식 퀴즈. 맞으면 점수를 보여 주세요" },
  { label: "투표", prompt: "현장학습, 영화 감상, 독서 토론 중에서 고르는 투표" },
  { label: "실험 기록", prompt: "실험 이름, 관찰, 결과를 남기는 실험 기록" },
];

const chipToneClass = {
  hot: style.badgeUrgent,
  mid: style.badgeSoon,
  cool: "",
};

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
  onCreateApp?: (input: { prompt: string }) => void;
  /** 앱 편집(스튜디오). 없으면 onFormClick */
  onEditApp?: (form: TAltForm, panel?: "settings") => void;
  onRefresh: () => void;
  onCopyFormLink?: (formId: string) => void;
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
    return period === "open" && !!form.mySubmitted;
  if (statusFilter === "open")
    return period === "open" && !form.mySubmitted;
  return true;
};

const ACTIVITY_LIST_SORT_KEY = "activityListSort";
const VALID_ACTIVITY_LIST_SORTS: TActivityListSort[] = [
  "default",
  "title",
  "updatedAt",
  "createdAt",
  "closeAt",
  "openAt",
];

const readStoredActivityListSort = (): TActivityListSort => {
  try {
    const stored = localStorage.getItem(
      ACTIVITY_LIST_SORT_KEY
    ) as TActivityListSort;
    return VALID_ACTIVITY_LIST_SORTS.includes(stored) ? stored : "default";
  } catch {
    return "default";
  }
};

const AltFormList = ({
  board,
  forms,
  isLoading,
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
  onCreateApp,
  onEditApp,
  onRefresh,
  onCopyFormLink,
  openApprovalRowId,
  onPendingApprovalCountChange,
  onGradeTodoCountChange,
}: Props) => {
  const { AltFormAPI, AltFormFavoriteAPI, AltSheetRowAPI } = useAPIv2();
  const { currentUser, currentSchool, currentRegistration, currentSeason } =
    useAuth();

  const [comboForm, setComboForm] = useState<TAltForm | null>(null);
  const [appDraft, setAppDraft] = useState<{ prompt: string } | null>(null);
  const [deleteForm, setDeleteForm] = useState<TAltForm | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionMenu, setActionMenu] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(
    null
  );
  const [approvalsSettled, setApprovalsSettled] = useState(false);
  const [cardView, setCardView] = useState(true);
  const [phone, setPhone] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 767px)").matches
      : false
  );
  const [typeFilter, setTypeFilter] = useState<
    "" | "app" | "quiz" | "assessment" | "form"
  >("");
  const [menuMore, setMenuMore] = useState(false);
  const [createMenu, setCreateMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [activityKeyword, setActivityKeyword] = useState("");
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

  const currentSeasonId =
    currentRegistration?.season || currentSeason?._id || undefined;

  useEffect(() => {
    setApprovalsSettled(false);
    setPinOverrides({});
  }, [board._id]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = () => setPhone(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const closeMenus = () => {
    setActionMenu(null);
    setMenuMore(false);
    setCreateMenu(false);
    setMenuPos(null);
  };

  useEffect(() => {
    if (!actionMenu && !createMenu) return;
    const onPointer = (event: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        closeMenus();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      const trigger = actionMenu ? menuTriggerRef.current : null;
      closeMenus();
      trigger?.focus();
    };
    const onScroll = (event: Event) => {
      if (actionMenuRef.current?.contains(event.target as Node)) return;
      if (actionMenu) closeMenus();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", closeMenus);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", closeMenus);
    };
  }, [actionMenu, createMenu]);

  // 메뉴 실제 크기를 재서 버튼 바로 아래(공간이 없으면 위)에 붙인다.
  useLayoutEffect(() => {
    const el = actionMenuRef.current;
    const trigger = menuTriggerRef.current;
    if (!actionMenu || !el || !trigger) return;
    const rect = trigger.getBoundingClientRect();
    const edge = 8;
    const gap = 4;
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const left = Math.max(
      edge,
      Math.min(rect.right - width, window.innerWidth - width - edge)
    );
    const below = rect.bottom + gap;
    const top =
      below + height <= window.innerHeight - edge
        ? below
        : Math.max(edge, rect.top - gap - height);
    setMenuPos((prev) =>
      prev && prev.top === top && prev.left === left ? prev : { top, left }
    );
  }, [actionMenu, menuMore]);

  // 채점 대기(학교 할 일과 동일 소스) — 이 보드분만 표시
  useEffect(() => {
    if (!currentSchool?._id) {
      setGradeTodos([]);
      onGradeTodoCountChange?.(0);
      return;
    }
    let cancelled = false;
    const key = schoolTodosCacheKey(currentSchool._id, currentSeasonId);
    // 채점 확정 직후 등 캐시가 남아 있으면 빠질 수 있어 보드 진입 시 갱신
    invalidateSchoolTodosCache(key);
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
  }, [board._id, currentSchool?._id, currentSeasonId]);

  const schoolRole = currentRegistration?.role || null;

  const listedForms = useMemo(
    () =>
      forms.map((f) => ({
        ...f,
        myRespondent: isFormRespondent(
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
    if (!myRole) return [];
    return listedForms.filter((f) => !f.settings.directInputMode);
  }, [listedForms, myRole]);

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
    if (!myRole) return [];
    return (canManage ? listedForms : submitForms).filter((f) => {
      if (todoUnsubmittedIds.has(f._id)) return false;
      if (!canManage && getActivityPeriodKind(f) === "closed") {
        const canViewSheet =
          !!f.settings.shareResponses || !!f.settings.showOwnResponse;
        if (!canViewSheet) return false;
      }
      return true;
    });
  }, [listedForms, myRole, canManage, submitForms, todoUnsubmittedIds]);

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

  const progressDenom = useMemo(() => {
    const users = board.members?.users || [];
    const students = users.filter((user) => user.role === "student");
    if (students.length > 0) return students.length;
    if (users.length > 0) return users.length;
    return null;
  }, [board.members]);

  const matchesType = (form: TAltForm) => {
    if (!typeFilter) return true;
    if (typeFilter === "app") return form.kind === "app";
    if (typeFilter === "quiz") return !!form.settings.quizMode;
    if (typeFilter === "assessment") return !!form.settings.assessmentMode;
    return (
      form.kind !== "app" &&
      !form.settings.quizMode &&
      !form.settings.assessmentMode
    );
  };

  const filteredActivityForms = useMemo(() => {
    if (!showActivity) return [];
    const typed = keywordActivityForms.filter(matchesType);
    if (!viewFilter) return typed;
    return typed.filter((f) => formMatchesStatus(f, viewFilter));
  }, [showActivity, viewFilter, keywordActivityForms, typeFilter]);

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
    const typed = keywordActivityForms.filter(matchesType);
    const unsubmitted = keywordTodoUnsubmitted.filter(matchesType);
    counts.todo = typeFilter
      ? unsubmitted.length
      : approvalTodoCounts.approve +
        approvalTodoCounts.outgoing +
        keywordGradeTodos.length +
        unsubmitted.length;
    for (const f of typed) {
      for (const key of statusKeys) {
        if (formMatchesStatus(f, key)) counts[key] += 1;
      }
    }
    return counts;
  }, [
    approvalTodoCounts,
    keywordGradeTodos.length,
    keywordTodoUnsubmitted,
    keywordActivityForms,
    typeFilter,
  ]);

  const hasActivityFilters = !!activityKeyword.trim() || !!viewFilter;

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
        if (f.mySubmitted) done += 1;
      } else if (f.mySubmitted) done += 1;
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
    for (const f of forms) {
      responseSum += f.responseCount ?? 0;
    }
    return {
      total: forms.length,
      responseSum,
    };
  }, [canManage, forms]);

  if (isLoading) return null;

  if (!myRole) {
    return (
      <div className={style.emptyState}>
        이 보드의 활동에 접근할 권한이 없습니다.
      </div>
    );
  }

  const handleExport = async (formId: string) => {
    try {
      const { formData } = await AltFormAPI.ExportAltForm({
        params: { _id: formId },
      });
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

  const layout: "phone" | "card" | "list" = phone
    ? "phone"
    : cardView
      ? "card"
      : "list";

  const renderProgress = (form: TAltForm) => {
    const bar = submissionProgress(form.responseCount, progressDenom);
    if (!bar) return null;
    return (
      <div className={style.actProg}>
        <div className={style.actBar} aria-hidden>
          <i style={{ width: `${Math.round(bar.ratio * 100)}%` }} />
        </div>
        <span>
          제출 <b>{bar.count}</b>
          {bar.denom ? `/${bar.denom}` : ""}
        </span>
      </div>
    );
  };

  const openActionMenu = (formId: string, trigger: HTMLButtonElement) => {
    setMenuMore(false);
    setCreateMenu(false);
    if (actionMenu === formId) {
      closeMenus();
      return;
    }
    menuTriggerRef.current = trigger;
    setMenuPos(null);
    setActionMenu(formId);
  };

  const renderActivityCard = (form: TAltForm) => {
    const effectiveCloseAt = getEffectiveTodoCloseAtLocal(form);
    const chip = deadlineChip(effectiveCloseAt);
    const period = getActivityPeriodKind(form);
    const isDirect = !!form.settings.directInputMode;
    const canEditForm = canModifyForm(form);
    const isApp = form.kind === "app";
    const showRespond =
      !isApp && !form.isDraft && !isDirect && form.myRespondent !== false;
    const hasDrafts =
      (form.myDraftCount ?? 0) > 0 ||
      !!(currentUser?._id && hasLocalComposeDraft(currentUser._id, form._id));
    const hasSubmitted =
      !!form.mySubmitted && form.settings.showOwnResponse !== false;
    const showMyResponses =
      !isApp && !isDirect && hasSubmitted && !!onViewMyResponses;
    const showSheet = !isApp && !!onOpenSheet;
    const showManageMenu = canManage;
    const face = activityFace(form);
    const status = activityStatusFace(form);
    const pinned = pinnedIds.has(form._id);
    const when =
      formatActivityWhen(form) || formatUpdatedDay(form.updatedAt) || "마감 없음";
    const isDraftLike = !!form.isDraft || form.appStatus === "draft";

    const openEdit = () => {
      if (isApp) (onEditApp || onFormClick)(form);
      else onFormClick(form);
    };
    const openView = () => {
      if (isApp) onFormClick(form);
      else if (showSheet) onOpenSheet!(form._id);
      else if (showRespond) onRespondForm(form._id);
      else if (canEditForm) openEdit();
    };
    const primaryLabel = showSheet
      ? layout === "list"
        ? "결과 보기"
        : (form.responseCount ?? 0) > 0
          ? `응답 보기 ${form.responseCount}`
          : "응답 보기"
      : isApp
        ? isDraftLike
          ? "편집"
          : "열기"
        : showRespond
          ? "응답하기"
          : canEditForm
            ? "편집"
            : "";
    const runPrimary = () => {
      if (showSheet) onOpenSheet!(form._id);
      else if (isApp && isDraftLike && canEditForm) openEdit();
      else if (isApp) onFormClick(form);
      else if (showRespond) onRespondForm(form._id);
      else if (canEditForm) openEdit();
    };

    const menuOpen = actionMenu === form._id;
    const menu = menuOpen && (
      <div
        ref={actionMenuRef}
        className={style.actMenu}
        role="menu"
        style={{
          top: menuPos?.top ?? 0,
          left: menuPos?.left ?? 0,
          visibility: menuPos ? "visible" : "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          role="menuitem"
          title="나에게만 적용돼요. 다른 사람에게는 바뀌지 않아요."
          onClick={() => {
            handleTogglePin(form);
            closeMenus();
          }}
        >
          <ActivityGlyph name="pin" />
          {pinned ? "내 고정 해제" : "내 목록에 고정"}
        </button>
        {canEditForm && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              openEdit();
              closeMenus();
            }}
          >
            <ActivityGlyph name="edit" />
            편집
          </button>
        )}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            openView();
            closeMenus();
          }}
        >
          <ActivityGlyph name="eye" />
          보기
        </button>
        {canEditForm && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              if (isApp) (onEditApp || onFormClick)(form, "settings");
              else onFormClick(form);
              closeMenus();
            }}
          >
            <ActivityGlyph name="settings" />
            설정
          </button>
        )}
        <hr />
        {!menuMore ? (
          <button
            type="button"
            role="menuitem"
            aria-expanded={false}
            onClick={() => setMenuMore(true)}
          >
            <ActivityGlyph name="more" />
            더보기
          </button>
        ) : (
          <>
            {showRespond && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onRespondForm(form._id);
                  closeMenus();
                }}
              >
                <ActivityGlyph name="edit" />
                응답 작성
              </button>
            )}
            {showMyResponses && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onViewMyResponses?.(form._id);
                  closeMenus();
                }}
              >
                <ActivityGlyph name="eye" />
                내 응답 보기
              </button>
            )}
            {showSheet && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenSheet!(form._id);
                  closeMenus();
                }}
              >
                <ActivityGlyph name="list" />
                기록 보기
              </button>
            )}
            {showManageMenu && onCopyFormLink && form.kind !== "app" && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCopyFormLink(form._id);
                  closeMenus();
                }}
              >
                <ActivityGlyph name="link" />
                링크 복사
              </button>
            )}
            {showManageMenu && form.kind !== "app" && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleExport(form._id)}
              >
                <ActivityGlyph name="upload" />
                다운로드
              </button>
            )}
            {showManageMenu && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleDuplicate(form._id)}
              >
                <ActivityGlyph name="copy" />
                복제
              </button>
            )}
            {showManageMenu && hasPreRegFields(form) && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setComboForm(form);
                  closeMenus();
                }}
              >
                <ActivityGlyph name="spark" />
                조합 생성
              </button>
            )}
            {showManageMenu &&
              (form.isDraft ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      closeMenus();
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
                    <ActivityGlyph name="eye" />
                    공개
                  </button>
                  <hr />
                  <button
                    type="button"
                    role="menuitem"
                    className={style.actMenuDanger}
                    onClick={() => {
                      setDeleteForm(form);
                      closeMenus();
                    }}
                  >
                    <ActivityGlyph name="trash" />
                    삭제
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={async () => {
                    closeMenus();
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
                  <ActivityGlyph name="eye" />
                  비공개로
                </button>
              ))}
          </>
        )}
      </div>
    );

    const moreBtn = (
      <div
        className={style.menuWrap}
        ref={menuOpen ? menuRef : undefined}
      >
        <button
          type="button"
          className={style.moreBtn}
          title="더보기"
          aria-label="더보기"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(e) => {
            e.stopPropagation();
            openActionMenu(form._id, e.currentTarget);
          }}
        >
          <ActivityGlyph name="more" size={18} />
        </button>
        {menu}
      </div>
    );

    const badges = (
      <>
        <span className={style.badge}>{face.tag}</span>
        <span className={style.status} data-status={status.kind}>
          {status.label}
        </span>
        {chip && (
          <span
            className={`${style.badge} ${chipToneClass[chip.tone]}`}
          >
            {chip.text}
          </span>
        )}
      </>
    );

    const metaBits: ReactNode[] = [<span key="when">{when}</span>];
    if (hasDrafts && period === "open" && !isDirect) {
      metaBits.push(
        onViewDrafts ? (
          <button
            key="draft"
            type="button"
            className={style.metaLink}
            onClick={(e) => {
              e.stopPropagation();
              onViewDrafts(form._id);
            }}
          >
            작성 중
          </button>
        ) : (
          <span key="draft">작성 중</span>
        )
      );
    }
    if (form.mySubmitted && period === "open" && !isDirect) {
      metaBits.push(<span key="mine">제출함</span>);
    }
    if (
      form.mySubmitted &&
      form.settings.allowMultipleResponses &&
      getRequiredResponseCount(form) == null &&
      period === "open" &&
      !isDirect
    ) {
      metaBits.push(<span key="more">추가 제출 가능</span>);
    }
    if (isApp && form.appStatus === "open") {
      metaBits.push(<span key="live">실시간</span>);
    }
    if (isDraftLike && (form.responseCount ?? 0) === 0) {
      metaBits.push(<span key="hidden">학생에게 안 보여요</span>);
    }
    if (isApp && form.appPublic) {
      metaBits.push(<span key="pub">외부 공개</span>);
    }

    const pinIcon = pinned && (
      <span className={style.pinMark} title="내 목록에 고정됨">
        <ActivityGlyph name="pin" size={14} />
      </span>
    );

    const primaryButton = primaryLabel && (
      <Button
        type="ghost"
        className={style.ghostBtn}
        onClick={(e: { stopPropagation: () => void }) => {
          e.stopPropagation();
          runPrimary();
        }}
      >
        {primaryLabel}
      </Button>
    );

    if (layout === "card") {
      return (
        <div
          key={form._id}
          className={style.actCard}
          data-hue={face.icon}
          onClick={runPrimary}
          role="button"
          tabIndex={0}
          aria-label={`${form.title} ${primaryLabel}`.trim()}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              runPrimary();
            }
          }}
        >
          <div className={style.actCardTop}>
            <span className={style.actTile}>
              <ActivityGlyph name={face.icon} size={18} />
            </span>
            {moreBtn}
          </div>
          <div className={style.actLineTitle}>
            <b className={style.actCardTitle}>{form.title}</b>
            {pinIcon}
          </div>
          <div className={style.actMeta}>{metaBits}</div>
          <div className={style.actBadges}>{badges}</div>
          <div className={style.actCardFoot}>{renderProgress(form)}</div>
        </div>
      );
    }

    if (layout === "list") {
      return (
        <div key={form._id} className={style.actLine} data-hue={face.icon}>
          <span className={style.actTile}>
            <ActivityGlyph name={face.icon} size={18} />
          </span>
          <div className={style.actLineMain}>
            <div className={style.actLineTitle}>
              <b>{form.title}</b>
              <span className={style.badge}>{face.tag}</span>
              {chip && (
                <span
                  className={`${style.badge} ${chipToneClass[chip.tone]}`}
                >
                  {chip.text}
                </span>
              )}
              {pinIcon}
            </div>
            <div className={style.actMeta}>{metaBits}</div>
          </div>
          <div>
            <span className={style.status} data-status={status.kind}>
          {status.label}
        </span>
          </div>
          <div>{renderProgress(form)}</div>
          <div className={style.actLineActs}>
            {primaryButton}
            {moreBtn}
          </div>
        </div>
      );
    }

    const progress = renderProgress(form);
    return (
      <div key={form._id} className={style.actRow} data-hue={face.icon}>
        <div className={style.actRowTop}>
          <span className={style.actTile}>
            <ActivityGlyph name={face.icon} size={18} />
          </span>
          <div className={style.actRowMain}>
            <div className={style.actTitle}>
              <b>{form.title}</b>
              {pinIcon}
            </div>
            <div className={style.actBadges}>{badges}</div>
            <div className={style.actMeta}>{metaBits}</div>
          </div>
        </div>
        <div className={style.actFoot}>
          {progress || <span className={style.actSpacer} />}
          {primaryButton}
          {moreBtn}
        </div>
      </div>
    );
  };

  const chipLabel = (value: string) => {
    if (value === "open") return "진행 중";
    if (value === "draft") return "초안";
    if (value === "submitted") return "제출완료";
    if (value === "todo") return "할 일";
    if (value === "closed") return "마감";
    if (value === "scheduled") return "예정";
    if (value === "direct") return "직접입력";
    return value;
  };

  const allCount = listedForms.filter((form) => {
    if (!matchesType(form)) return false;
    return formMatchesKeyword(form, activityKeyword);
  }).length;

  const chips = (
    <div className={style.actChips} role="group" aria-label="활동 보기">
      <button
        type="button"
        className={style.actChip}
        aria-pressed={!viewFilter}
        onClick={() => setViewFilter("")}
      >
        전체 <i>{allCount}</i>
      </button>
      {(
        [
          "todo",
          "open",
          "submitted",
          "closed",
          "scheduled",
          "draft",
          "direct",
        ] as const
      ).map((value) => {
        const count = viewCounts[value] || 0;
        if (count <= 0) return null;
        return (
          <button
            key={value}
            type="button"
            className={style.actChip}
            aria-pressed={viewFilter === value}
            onClick={() => setViewFilter(value)}
          >
            {chipLabel(value)} <i>{count}</i>
          </button>
        );
      })}
    </div>
  );

  const searchField = (
    <label className={style.actSearch}>
      <ActivityGlyph name="search" size={16} />
      <input
        type="search"
        placeholder="활동 검색 (제목, 설명)"
        aria-label="활동 검색"
        value={activityKeyword}
        onChange={(e) => setActivityKeyword(e.target.value)}
      />
    </label>
  );

  const typeOptions = (
    <>
      <option value="">전체</option>
      <option value="app">앱</option>
      <option value="quiz">퀴즈</option>
      <option value="assessment">평가</option>
      <option value="form">양식</option>
    </>
  );

  const sortField = (
    <label className={style.actSelect}>
      <select
        aria-label="활동 정렬"
        value={activityListSort}
        onChange={(e) =>
          handleActivityListSortChange(e.target.value as TActivityListSort)
        }
      >
        <option value="default">기본 정렬</option>
        <option value="title">이름순</option>
        <option value="updatedAt">최근 수정순</option>
        <option value="createdAt">생성일순</option>
        <option value="closeAt">마감 임박순</option>
        <option value="openAt">시작일순</option>
      </select>
      <ActivityGlyph name="chevron" size={14} />
    </label>
  );

  const createButton = canManage && (
    <div className={style.menuWrap} ref={createMenu ? menuRef : undefined}>
      <Button
        className={style.primaryBtn}
        ariaLabel="만들기"
        onClick={() => {
          setActionMenu(null);
          setCreateMenu((open) => !open);
        }}
      >
        <>
          <ActivityGlyph name="plus" size={16} />
          만들기
          <ActivityGlyph name="chevron" size={14} />
        </>
      </Button>
      {createMenu && (
        <div className={style.createMenu} role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setCreateMenu(false);
              setAppDraft({ prompt: "" });
            }}
          >
            <ActivityGlyph name="spark" />
            앱 만들기
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setCreateMenu(false);
              onCreateForm();
            }}
          >
            <ActivityGlyph name="plus" />
            양식 만들기
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setCreateMenu(false);
              importRef.current?.click();
            }}
          >
            <ActivityGlyph name="upload" />
            가져오기
          </button>
        </div>
      )}
    </div>
  );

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
            <NowCard
              key={`grade_${item.formId}`}
              icon="edit"
              kicker={`채점 대기${pending > 0 ? ` ${pending}건` : ""}`}
              title={item.formTitle}
              doc="채점이 필요한 제출이 있어요"
              actionLabel="채점하기"
              cardTitle="채점하기"
              onOpen={() => onOpenSheet?.(item.formId)}
            />
          );
        })}
        unsubmittedCount={filteredTodoUnsubmitted.length}
        unsubmittedCards={filteredTodoUnsubmitted.map((form) => {
          const chip = deadlineChip(getEffectiveTodoCloseAtLocal(form));
          const open = () =>
            form.kind === "app" ? onFormClick(form) : onRespondForm(form._id);
          return (
            <NowCard
              key={`todo_${form._id}`}
              icon={activityFace(form).icon}
              kicker={
                chip?.text === "오늘"
                  ? "오늘 마감"
                  : chip
                    ? `${chip.text} 마감`
                    : "제출 필요"
              }
              urgency={chip && chip.tone !== "cool" ? chip.tone : undefined}
              title={form.title}
              doc="아직 내지 않았어요"
              meta={formatActivityWhen(form)}
              actionLabel={form.kind === "app" ? "열기" : "응답하기"}
              onOpen={open}
            />
          );
        })}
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
        <div className={style.emptyState}>불러오는 중...</div>
      ) : showActivity ? (
        <section className={style.actSection} aria-label="활동">
          {phone ? (
            <>
              <div className={style.actHead}>
                <div className={style.actHeadText}>
                  <h2>
                    활동
                    <span className={style.cnt}>
                      {filteredActivityForms.length}
                    </span>
                  </h2>
                  <span className={style.actStats}>
                    제출완료 <b>{submitStats.done}</b>
                    {manageStats && (
                      <>
                        {" · "}총 응답 <b>{manageStats.responseSum}</b>
                      </>
                    )}
                  </span>
                </div>
                {createButton}
              </div>
              <div className={style.actTool}>
                {searchField}
                <label
                  className={`${style.actSelect} ${style.actSelectIcon} ${
                    typeFilter ? style.actSelectOn : ""
                  }`}
                  title="유형"
                >
                  <ActivityGlyph name="filter" size={18} />
                  <select
                    aria-label="활동 유형"
                    value={typeFilter}
                    onChange={(e) =>
                      setTypeFilter(e.target.value as typeof typeFilter)
                    }
                  >
                    {typeOptions}
                  </select>
                </label>
                {sortField}
              </div>
              {chips}
            </>
          ) : (
            <div className={style.actTool}>
              {searchField}
              {chips}
              <div className={style.actToolTail}>
                <label
                  className={`${style.actSelect} ${
                    typeFilter ? style.actSelectOn : ""
                  }`}
                >
                  <select
                    aria-label="활동 유형"
                    value={typeFilter}
                    onChange={(e) =>
                      setTypeFilter(e.target.value as typeof typeFilter)
                    }
                  >
                    <option value="">유형 전체</option>
                    <option value="app">앱</option>
                    <option value="quiz">퀴즈</option>
                    <option value="assessment">평가</option>
                    <option value="form">양식</option>
                  </select>
                  <ActivityGlyph name="chevron" size={14} />
                </label>
                {sortField}
                <div className={style.actSeg} role="group" aria-label="보기">
                  <button
                    type="button"
                    aria-pressed={!cardView}
                    onClick={() => setCardView(false)}
                  >
                    <ActivityGlyph name="list" size={16} /> 목록
                  </button>
                  <button
                    type="button"
                    aria-pressed={cardView}
                    onClick={() => setCardView(true)}
                  >
                    <ActivityGlyph name="grid" size={16} /> 카드
                  </button>
                </div>
                {createButton}
              </div>
            </div>
          )}
          <input
            ref={importRef}
            type="file"
            accept=".json"
            style={{ display: "none" }}
            onChange={handleImport}
          />
          {filteredActivityForms.length === 0 ? (
            <div className={style.actEmpty}>
              {hasActivityFilters || typeFilter
                ? "조건에 맞는 활동이 없습니다."
                : "활동이 없습니다."}
            </div>
          ) : layout === "card" ? (
            <div className={style.actGrid}>
              {sortedActivityForms.map(renderActivityCard)}
            </div>
          ) : layout === "list" ? (
            <div className={style.actLines}>
              {sortedActivityForms.map(renderActivityCard)}
            </div>
          ) : (
            <div className={style.actList}>
              {pinnedActivityForms.length > 0 && (
                <>
                  <div className={style.pinLab}>
                    <ActivityGlyph name="pin" size={14} />
                    고정 · {pinnedActivityForms.length}
                  </div>
                  {pinnedActivityForms.map(renderActivityCard)}
                </>
              )}
              {unpinnedActivityForms.map(renderActivityCard)}
            </div>
          )}
        </section>
      ) : null}

      {comboForm && (
        <CombinationGenerator
          form={comboForm}
          onClose={() => setComboForm(null)}
          onGenerated={onRefresh}
        />
      )}

      {deleteForm && (
        <Popup
          title="양식 삭제"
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
                className={style.ghostBtn}
                onClick={() => setDeleteForm(null)}
                disabled={isDeleting}
              >
                취소
              </Button>
              <Button
                type="ghost"
                className={style.ghostBtn}
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                style={{ color: "var(--status-error)" }}
              >
                {isDeleting ? "삭제 중..." : "삭제"}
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
              경고: 삭제하면 복구할 수 없습니다.
            </div>
            <strong>{deleteForm.title}</strong> 양식을 정말 삭제하시겠습니까?
            <br />
            <span className={style.deleteNote}>
              연결된 응답·기록 데이터도 함께 삭제됩니다. 이 작업은 되돌릴 수
              없습니다.
            </span>
          </div>
        </Popup>
      )}
      {appDraft && (
        <Popup
          title="앱 만들기"
          setState={(open: boolean) => {
            if (!open) setAppDraft(null);
          }}
          closeBtn
          style={{ maxWidth: "640px", width: "100%" }}
          footer={
            <Button
              type="solid"
              className={style.primaryBtn}
              disabled={!appDraft.prompt.trim()}
              onClick={() => {
                onCreateApp?.({ prompt: appDraft.prompt.trim() });
                setAppDraft(null);
              }}
            >
              만들기
            </Button>
          }
        >
          <div className={style.appPrompt}>
            <p className={style.appPromptTitle}>어떤 앱을 만들고 싶나요?</p>
            <textarea
              className={style.appPromptInput}
              aria-label="어떤 앱을 만들고 싶나요?"
              value={appDraft.prompt}
              placeholder="예: 읽은 책과 느낀 점을 남기는 독서 기록장"
              onChange={(event) => setAppDraft({ prompt: event.target.value })}
            />
            <div className={style.actChips}>
              {APP_EXAMPLES.map((example) => (
                <button
                  key={example.label}
                  type="button"
                  className={style.actChip}
                  aria-pressed={appDraft.prompt === example.prompt}
                  onClick={() => setAppDraft({ prompt: example.prompt })}
                >
                  {example.label}
                </button>
              ))}
            </div>
          </div>
        </Popup>
      )}
    </div>
  );
};

export default AltFormList;
