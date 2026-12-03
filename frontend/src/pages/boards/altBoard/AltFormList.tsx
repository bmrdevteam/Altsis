import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; left: number } | null>(null);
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
  const [activityKeyword, setActivityKeyword] = useState("");
  const [typeMenu, setTypeMenu] = useState(false);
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

  useEffect(() => {
    if (!actionMenu && !createMenu) return;
    const onPointer = (event: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setActionMenu(null);
        setMenuMore(false);
        setCreateMenu(false);
      }
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [actionMenu, createMenu]);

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

  const renderProgress = (form: TAltForm, where: "phone" | "card" | "list") => {
    const bar = submissionProgress(form.responseCount, progressDenom);
    if (!bar) return null;
    const width = `${Math.round(bar.ratio * 100)}%`;
    const track = (
      <div className={style.actBar} aria-hidden>
        <i style={{ width, background: bar.color }} />
      </div>
    );
    if (where === "phone") {
      return (
        <div className={style.actPg}>
          <div className={style.actNum}>
            <span>제출</span>
            {bar.count}
          </div>
          {track}
        </div>
      );
    }
    if (where === "list") {
      return (
        <div className={style.actLineProg}>
          {track}
          <span>
            {bar.denom ? (
              <>
                <b>{bar.count}</b>/{bar.denom} 제출
              </>
            ) : (
              <>
                제출 <b>{bar.count}</b>
              </>
            )}
          </span>
        </div>
      );
    }
    return (
      <div className={style.actPg}>
        {track}
        <span>
          {bar.denom ? (
            <>
              <b>{bar.count}</b>/{bar.denom}
            </>
          ) : (
            <>
              제출 <b>{bar.count}</b>
            </>
          )}
        </span>
      </div>
    );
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
    const when = formatActivityWhen(form);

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
        ? form.isDraft || form.appStatus === "draft"
          ? "편집"
          : "열기"
        : showRespond
          ? "응답하기"
          : canEditForm
            ? "편집"
            : "";
    const runPrimary = () => {
      if (showSheet) onOpenSheet!(form._id);
      else if (isApp && (form.isDraft || form.appStatus === "draft") && canEditForm)
        openEdit();
      else if (isApp) onFormClick(form);
      else if (showRespond) onRespondForm(form._id);
      else if (canEditForm) openEdit();
    };
    const primarySolid =
      layout === "phone" &&
      (primaryLabel.startsWith("응답 보기") || primaryLabel === "응답하기") &&
      period === "open" &&
      !form.mySubmitted;

    const statusClass =
      status.kind === "draft"
        ? style.stDraft
        : status.kind === "end"
          ? style.stEnd
          : status.kind === "soon"
            ? style.stSoon
            : style.stLive;

    const tile = (
      <div
        className={`${style.actTile} ${isApp ? style.actTileApp : ""}`}
        style={{ background: face.tileBg, color: face.tileColor }}
      >
        <ActivityGlyph name={face.icon} size={18} />
      </div>
    );

    const menu = actionMenu === form._id && (
      <div
        className={style.actMenu}
        role="menu"
        style={menuAnchor ? { position: "fixed", top: menuAnchor.top, left: menuAnchor.left, right: "auto", bottom: "auto" } : undefined}
      >
        <button
          type="button"
          className={pinned ? style.actMenuDanger : undefined}
          title="나에게만 적용돼요. 다른 사람에게는 바뀌지 않아요."
          onClick={(e) => {
            e.stopPropagation();
            handleTogglePin(form);
            setActionMenu(null);
          }}
        >
          <ActivityGlyph name="pin" />
          {pinned ? "내 고정 해제" : "내 목록에 고정"}
        </button>
        {canEditForm && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openEdit();
              setActionMenu(null);
            }}
          >
            <ActivityGlyph name="edit" />
            편집
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openView();
            setActionMenu(null);
          }}
        >
          <ActivityGlyph name="eye" />
          보기
        </button>
        {canEditForm && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isApp) (onEditApp || onFormClick)(form, "settings");
              else onFormClick(form);
              setActionMenu(null);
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
            onClick={(e) => {
              e.stopPropagation();
              setMenuMore(true);
            }}
          >
            <ActivityGlyph name="more" />
            더보기
          </button>
        ) : (
          <>
            {showRespond && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRespondForm(form._id);
                  setActionMenu(null);
                }}
              >
                응답 작성
              </button>
            )}
            {showMyResponses && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onViewMyResponses?.(form._id);
                  setActionMenu(null);
                }}
              >
                내 응답 보기
              </button>
            )}
            {showSheet && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenSheet!(form._id);
                  setActionMenu(null);
                }}
              >
                기록 보기
              </button>
            )}
            {showManageMenu && onCopyFormLink && form.kind !== "app" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCopyFormLink(form._id);
                  setActionMenu(null);
                }}
              >
                <ActivityGlyph name="link" />
                링크 복사
              </button>
            )}
            {showManageMenu && form.kind !== "app" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleExport(form._id);
                }}
              >
                다운로드
              </button>
            )}
            {showManageMenu && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDuplicate(form._id);
                }}
              >
                <ActivityGlyph name="copy" />
                복제
              </button>
            )}
            {showManageMenu && hasPreRegFields(form) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setComboForm(form);
                  setActionMenu(null);
                }}
              >
                조합 생성
              </button>
            )}
            {showManageMenu &&
              (form.isDraft ? (
                <>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      setActionMenu(null);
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
                    공개
                  </button>
                  <button
                    type="button"
                    className={style.actMenuDanger}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteForm(form);
                      setActionMenu(null);
                    }}
                  >
                    <ActivityGlyph name="trash" />
                    삭제
                  </button>
                </>
              ) : (
                <button
                  type="button"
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
        ref={actionMenu === form._id ? menuRef : undefined}
      >
        <button
          type="button"
          className={layout === "card" ? style.moreBtn : style.moreBtn}
          title="더보기"
          aria-label="더보기"
          aria-expanded={actionMenu === form._id}
          onClick={(e) => {
            e.stopPropagation();
            setMenuMore(false);
            setCreateMenu(false);
            if (actionMenu === form._id) {
              setActionMenu(null);
              setMenuAnchor(null);
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const menuWidth = 200;
            const menuHeight = 260;
            const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
            const below = rect.bottom + 6;
            const top = below + menuHeight > window.innerHeight - 8
              ? Math.max(8, rect.top - menuHeight - 6)
              : below;
            setMenuAnchor({ top, left });
            setActionMenu(form._id);
          }}
        >
          <ActivityGlyph name="more" />
        </button>
        {menu}
      </div>
    );

    const metaBits: ReactNode[] = [];
    if (layout !== "card") {
      metaBits.push(
        <span key="st" className={`${style.st} ${statusClass}`}>
          {status.label}
        </span>
      );
    }
    if (hasDrafts && period === "open" && !isDirect) {
      metaBits.push(
        onViewDrafts ? (
          <button
            key="draft"
            type="button"
            className={style.formCardHintBtn}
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
    if ((form.isDraft || form.appStatus === "draft") && (form.responseCount ?? 0) === 0) {
      metaBits.push(<span key="hidden">학생에게 안 보여요</span>);
    }
    if (isApp && form.appPublic) {
      metaBits.push(<span key="pub">외부 공개</span>);
    }

    if (layout === "card") {
      return (
        <div
          key={form._id}
          className={style.actCard}
          onClick={runPrimary}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              runPrimary();
            }
          }}
        >
          <div
            className={style.actCover}
            style={{
              background: face.cover,
              borderBottom: face.saturated ? undefined : "1px solid #f0f0f0",
            }}
          >
            <div
              className={style.actCoverBig}
              style={{
                background: face.saturated ? "rgba(255,255,255,.9)" : face.tileBg,
                color: face.saturated ? "#000" : face.tileColor,
                boxShadow: face.saturated
                  ? "0 2px 6px rgba(0,0,0,.08)"
                  : "none",
              }}
            >
              <ActivityGlyph name={face.icon} size={24} />
            </div>
            {isApp ? (
              <span className={style.actCoverTag}>앱</span>
            ) : (
              <span className={style.actCoverKind}>{face.tag}</span>
            )}
          </div>
          <div className={style.actCardBody}>
            <b>{form.title}</b>
            <div className={style.actCardMeta}>
              {when || formatUpdatedDay(form.updatedAt) || "마감 없음"}
              {isApp && form.appStatus === "open" && <span>실시간</span>}
              {(form.isDraft || form.appStatus === "draft") && (form.responseCount ?? 0) === 0 && (
                <span>학생에게 안 보여요</span>
              )}
              {chip && (
                <span
                  className={`${style.dday} ${
                    chip.tone === "hot"
                      ? style.ddayHot
                      : chip.tone === "mid"
                        ? style.ddayMid
                        : style.ddayCool
                  }`}
                >
                  {chip.text}
                </span>
              )}
            </div>
            <div style={{ marginTop: 8 }}>
              <span className={`${style.st} ${statusClass}`}>{status.label}</span>
            </div>
            <div className={style.actCardFoot}>
              <div>{renderProgress(form, "card")}</div>
              {moreBtn}
            </div>
          </div>
        </div>
      );
    }

    if (layout === "list") {
      return (
        <div key={form._id} className={style.actLine}>
          {tile}
          <div className={style.actLineMain}>
            <b>
              {form.title}{" "}
              {isApp ? (
                <span className={style.appTag}>앱</span>
              ) : (
                <span className={style.kindTag}>{face.tag}</span>
              )}
              {pinned && (
                <span className={style.pinMark} style={{ marginLeft: 6 }}>
                  <ActivityGlyph name="pin" size={10} />
                </span>
              )}
            </b>
            <div className={style.actLineMeta}>
              {when || formatUpdatedDay(form.updatedAt) || "마감 없음"}
              {isApp && form.appStatus === "open" && <span>실시간</span>}
              {chip && (
                <span
                  className={`${style.dday} ${
                    chip.tone === "hot"
                      ? style.ddayHot
                      : chip.tone === "mid"
                        ? style.ddayMid
                        : style.ddayCool
                  }`}
                >
                  {chip.text}
                </span>
              )}
            </div>
          </div>
          <div className={style.actLineStatus}>
            <span className={`${style.st} ${statusClass}`}>{status.label}</span>
          </div>
          {renderProgress(form, "list")}
          <div className={style.actLineActs}>
            {primaryLabel && (
              <button
                type="button"
                className={style.ghostBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  runPrimary();
                }}
              >
                {primaryLabel}
              </button>
            )}
            {moreBtn}
          </div>
        </div>
      );
    }

    return (
      <div key={form._id} className={style.actRow}>
        <div className={style.actRowTop}>
          {tile}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className={style.actTitle}>
              {form.title}
              {isApp && <span className={style.appTag}>앱</span>}
              {pinned && (
                <span className={style.pinMark}>
                  <ActivityGlyph name="pin" size={10} />
                  고정
                </span>
              )}
            </div>
            <div className={style.actSub}>{metaBits}</div>
          </div>
        </div>
        <div className={style.actFoot}>
          {renderProgress(form, "phone")}
          {primaryLabel && (
            <button
              type="button"
              className={primarySolid ? style.priBtn : style.ghostBtn}
              onClick={(e) => {
                e.stopPropagation();
                runPrimary();
              }}
            >
              {primaryLabel}
            </button>
          )}
          {moreBtn}
        </div>
      </div>
    );
  };

  const chipLabel = (value: string, compact: boolean) => {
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

  const renderChips = (compact: boolean) => {
    const order = compact
      ? (["todo", "open", "submitted", "closed", "scheduled", "draft", "direct"] as const)
      : (["open", "draft", "closed", "submitted", "scheduled", "todo", "direct"] as const);
    return (
      <div
        className={`${style.actChips} ${compact ? style.phoneOnly : ""}`}
        role="radiogroup"
        aria-label="활동 보기"
      >
        <button
          type="button"
          className={`${style.actChip} ${!viewFilter ? style.actChipOn : ""}`}
          aria-pressed={!viewFilter}
          onClick={() => setViewFilter("")}
        >
          전체{!compact && <i>{allCount}</i>}
        </button>
        {order.map((value) => {
          const count = viewCounts[value] || 0;
          if (count <= 0) return null;
          const active = viewFilter === value;
          const tone =
            compact && !active
              ? value === "todo"
                ? style.actChipTodo
                : value === "open"
                  ? style.actChipLive
                  : value === "submitted"
                    ? style.actChipDone
                    : ""
              : "";
          return (
            <button
              key={value}
              type="button"
              className={`${style.actChip} ${tone} ${active ? style.actChipOn : ""}`}
              aria-pressed={active}
              onClick={() => setViewFilter(value)}
            >
              {chipLabel(value, compact)}
              {compact ? ` ${count}` : <i>{count}</i>}
            </button>
          );
        })}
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
              className={style.nowCard}
              title="채점하기"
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
              <div
                className={style.nowTile}
                style={{ background: "#d488061a", color: "#d48806" }}
              >
                <ActivityGlyph name="edit" size={18} />
              </div>
              <div className={style.nowBody}>
                <div className={style.nowKicker} style={{ color: "#d48806" }}>
                  채점 대기{pending > 0 ? ` ${pending}건` : ""}
                </div>
                <b className={style.nowTitle}>{item.formTitle}</b>
                <div className={style.nowDoc}>채점이 필요한 제출이 있어요</div>
                <div className={style.nowFoot}>
                  <span />
                  <button
                    type="button"
                    className={style.ghostBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenSheet?.(item.formId);
                    }}
                  >
                    채점하기
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        unsubmittedCount={filteredTodoUnsubmitted.length}
        unsubmittedCards={filteredTodoUnsubmitted.map((form) => {
          const chip = deadlineChip(getEffectiveTodoCloseAtLocal(form));
          const hot = chip?.tone === "hot";
          const color = hot ? "#cf1322" : "#d48806";
          const open = () =>
            form.kind === "app" ? onFormClick(form) : onRespondForm(form._id);
          return (
            <div
              key={`todo_${form._id}`}
              className={style.nowCard}
              onClick={open}
              role="button"
              tabIndex={0}
            >
              <div
                className={style.nowTile}
                style={{ background: `${color}1a`, color }}
              >
                <ActivityGlyph name="quiz" size={18} />
              </div>
              <div className={style.nowBody}>
                <div className={style.nowKicker} style={{ color }}>
                  {chip?.text === "오늘"
                    ? "오늘 마감"
                    : chip
                      ? `${chip.text} 마감`
                      : "제출 필요"}
                </div>
                <b className={style.nowTitle}>{form.title}</b>
                <div className={style.nowDoc}>아직 내지 않았어요</div>
                <div className={style.nowFoot}>
                  <span />
                  <button
                    type="button"
                    className={hot ? style.priBtn : style.ghostBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      open();
                    }}
                  >
                    {form.kind === "app" ? "열기" : "응답하기"}
                  </button>
                </div>
              </div>
            </div>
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
      <section className={style.actSection}>
        <div className={`${style.actHead} ${style.phoneOnly}`}>
          <h2>
            활동 <span className={style.cnt}>{filteredActivityForms.length}</span>
          </h2>
          <span className={style.actStat}>
            제출완료 <b>{submitStats.done}</b>
          </span>
          {manageStats && (
            <span className={style.actStat}>
              총 응답 <b>{manageStats.responseSum}</b>
            </span>
          )}
          <div className={style.actTools}>
            <button
              type="button"
              className={style.actIconBtn}
              title="유형"
              aria-pressed={typeMenu}
              onClick={() => setTypeMenu((open) => !open)}
            >
              <ActivityGlyph name="filter" />
            </button>
            {canManage && (
              <>
                <button
                  type="button"
                  className={style.actAppBtn}
                  aria-label="앱 만들기"
                  onClick={() => setAppDraft({ prompt: "" })}
                >
                  <ActivityGlyph name="spark" size={13} />
                  앱 만들기
                </button>
                <button
                  type="button"
                  className={style.actIconBtn}
                  title="양식 만들기"
                  aria-label="양식 만들기"
                  onClick={onCreateForm}
                >
                  <ActivityGlyph name="plus" />
                </button>
                <button
                  type="button"
                  className={style.actIconBtn}
                  title="JSON 가져오기"
                  onClick={() => importRef.current?.click()}
                >
                  <ActivityGlyph name="upload" />
                </button>
              </>
            )}
          </div>
        </div>
        <div className={`${style.actSearchRow} ${style.phoneOnly}`}>
          <label className={style.actSearch}>
            <ActivityGlyph name="search" size={15} />
            <input
              type="search"
              placeholder="활동 검색 (제목, 설명)"
              value={activityKeyword}
              onChange={(e) => setActivityKeyword(e.target.value)}
            />
          </label>
          <label className={style.actSelect}>
            <em>정렬</em>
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
        </div>
        {renderChips(true)}
        {typeMenu && phone && (
          <div className={style.actMenu} style={{ position: "relative", width: 160, margin: "0 0 8px auto" }}>
            {(
              [
                ["", "전체"],
                ["app", "앱"],
                ["quiz", "퀴즈"],
                ["assessment", "평가"],
                ["form", "양식"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value || "all"}
                type="button"
                onClick={() => {
                  setTypeFilter(value);
                  setTypeMenu(false);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className={`${style.actTool} ${style.desktopOnly}`}>
          <label className={style.actSearch}>
            <ActivityGlyph name="search" size={15} />
            <input
              type="search"
              placeholder="활동 검색 (제목, 설명)"
              value={activityKeyword}
              onChange={(e) => setActivityKeyword(e.target.value)}
            />
          </label>
          {renderChips(false)}
          <div className={style.actToolTail}>
            <label className={style.actGhost}>
              <ActivityGlyph name="filter" size={15} />
              유형:{" "}
              <select
                aria-label="활동 유형"
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as typeof typeFilter)
                }
              >
                <option value="">전체</option>
                <option value="app">앱</option>
                <option value="quiz">퀴즈</option>
                <option value="assessment">평가</option>
                <option value="form">양식</option>
              </select>
              <ActivityGlyph name="chevron" size={13} />
            </label>
            <label className={style.actGhost}>
              <ActivityGlyph name="sort" size={15} />
              <select
                aria-label="활동 정렬"
                value={activityListSort}
                onChange={(e) =>
                  handleActivityListSortChange(
                    e.target.value as TActivityListSort
                  )
                }
              >
                <option value="default">기본 정렬</option>
                <option value="title">이름순</option>
                <option value="updatedAt">최근 수정순</option>
                <option value="createdAt">생성일순</option>
                <option value="closeAt">마감 임박순</option>
                <option value="openAt">시작일순</option>
              </select>
            </label>
            <div className={style.actSeg} role="group" aria-label="보기">
              <button
                type="button"
                className={!cardView ? style.on : ""}
                onClick={() => setCardView(false)}
              >
                <ActivityGlyph name="list" size={15} /> 목록
              </button>
              <button
                type="button"
                className={cardView ? style.on : ""}
                onClick={() => setCardView(true)}
              >
                <ActivityGlyph name="grid" size={15} /> 카드
              </button>
            </div>
            {canManage && (
              <>
                <div className={style.actSplit} ref={createMenu ? menuRef : undefined}>
                  <button
                    type="button"
                    className={style.actCreate}
                    onClick={() => {
                      setActionMenu(null);
                      setCreateMenu((open) => !open);
                    }}
                  >
                    <ActivityGlyph name="plus" size={15} /> 만들기
                  </button>
                  <button
                    type="button"
                    className={style.actCaret}
                    aria-label="만들기 더보기"
                    onClick={() => {
                      setActionMenu(null);
                      setCreateMenu((v) => !v);
                    }}
                  >
                    <ActivityGlyph name="chevron" size={14} />
                  </button>
                  {createMenu && (
                    <div className={style.actMenu} style={{ top: "calc(100% + 6px)", bottom: "auto" }}>
                      <button
                        type="button"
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
              </>
            )}
          </div>
        </div>
        <input
          ref={importRef}
          type="file"
          accept=".json"
          style={{ display: "none" }}
          onChange={handleImport}
        />
        {filteredActivityForms.length === 0 ? (
          <div className={style.emptyState}>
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
                onClick={() => setDeleteForm(null)}
                disabled={isDeleting}
              >
                취소
              </Button>
              <Button
                type="ghost"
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
            <span style={{ color: "var(--text-color-2)", fontSize: 13 }}>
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
          style={{ maxWidth: "720px", width: "100%" }}
          footer={
            <Button
              type="solid"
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
          <div style={{ display: "grid", gap: 12 }}>
            <strong style={{ fontSize: 18 }}>어떤 앱을 만들고 싶나요?</strong>
            <textarea
              aria-label="어떤 앱을 만들고 싶나요?"
              value={appDraft.prompt}
              placeholder="예: 읽은 책과 느낀 점을 남기는 독서 기록장"
              onChange={(event) => setAppDraft({ prompt: event.target.value })}
              style={{
                width: "100%",
                minHeight: 140,
                borderRadius: 16,
                padding: 14,
                font: "inherit",
                fontSize: 16,
                resize: "vertical",
              }}
            />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {APP_EXAMPLES.map((example) => (
                <button
                  key={example.label}
                  type="button"
                  onClick={() => setAppDraft({ prompt: example.prompt })}
                  style={{
                    borderRadius: 999,
                    padding: "8px 12px",
                    cursor: "pointer",
                    background: "var(--background-color-1)",
                    color: "var(--text-color-1)",
                    border: appDraft.prompt === example.prompt
                      ? "2px solid var(--accent-1)"
                      : "1px solid var(--border-color)",
                  }}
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
