import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import _ from "lodash";
import { filterAndApplyTargets } from "pages/goals/goalItemCatalog";
import { goalItemKind, hrefForGoalItem } from "pages/goals/goalHref";
import { goalChipLabels, goalItemValue } from "pages/goals/goalItemLabel";
import { sortByItemOrder } from "pages/goals/goalItemOrder";
import {
  getGoalsCached,
  goalsCacheKey,
  subscribeGoalsCacheInvalidation,
} from "pages/goals/goalsCache";
import {
  readHiddenGoalItemIds,
  visibleGoalItemIds,
  subscribeGoalSidebarPrefs,
  TGoalSidebarChip,
} from "pages/goals/goalSidebarPrefs";
import {
  goalsSidebarMode,
  schoolGoalsSettingsPath,
} from "pages/goals/goalSidebarVisibility";
import { useEffect, useMemo, useState } from "react";
import {
  appendEvaluationSummary,
  computeArchiveSummary,
  BOARD_TOTAL_ITEM_ID,
  computeBoardSummary,
  computeCreatedSummary,
  computeEnrolledSummary,
  computeMentoringBaseSummary,
  remainingOf,
  aggregateMentoringEvaluationCounts,
  withItemIds,
  TSummaryItem,
} from "utils/computeCourseSummaries";
import style from "./sidebar.module.scss";

type Props = {
  open: boolean;
  onNavigate?: () => void;
};

/** 줄이 이보다 많으면, 메뉴가 길 때 목표 칸이 줄어들어 자리를 내준다 */
const ROWS_ALWAYS_SHOWN = 2;

const COLLAPSE_KEY = "goals.sidebarCollapsed";

const ratioPct = (item: Pick<TSummaryItem, "current" | "total">) => {
  if (item.total == null || item.total <= 0 || item.current == null) return 0;
  return Math.min(100, Math.round((item.current / item.total) * 100));
};

const readCollapsed = (schoolId: string, userId: string) => {
  try {
    return localStorage.getItem(`${COLLAPSE_KEY}:${schoolId}:${userId}`) === "1";
  } catch {
    return false;
  }
};

const writeCollapsed = (
  schoolId: string,
  userId: string,
  collapsed: boolean
) => {
  try {
    localStorage.setItem(
      `${COLLAPSE_KEY}:${schoolId}:${userId}`,
      collapsed ? "1" : "0"
    );
  } catch {
    /* ignore */
  }
};

const kindClass = (kind: TGoalSidebarChip["kind"]) => {
  switch (kind) {
    case "enrolled":
      return style.goals_kind_enrolled;
    case "created":
      return style.goals_kind_created;
    case "mentoring":
      return style.goals_kind_mentoring;
    case "archive":
      return style.goals_kind_archive;
    case "board":
      return style.goals_kind_board;
    default:
      return style.goals_kind_other;
  }
};

const GoalsSidebarWidget = ({ open, onNavigate }: Props) => {
  const { GoalAPI, SyllabusAPI, EnrollmentAPI } = useAPIv2();
  const { currentSchool, currentSeason, currentRegistration, currentUser } = useAuth();
  const navigate = useAppNavigate();
  /** 로드된 전체 후보 (선택·순서 적용 전). 아직 읽지 않았으면 null */
  const [allItems, setAllItems] = useState<TGoalSidebarChip[] | null>(null);
  const [itemOrder, setItemOrder] = useState<string[]>([]);
  const [prefsTick, setPrefsTick] = useState(0);
  const [dataTick, setDataTick] = useState(0);
  const [collapsed, setCollapsed] = useState(false);

  const seasonId =
    currentRegistration?.season || currentSeason?._id || undefined;
  const isTeacher = currentRegistration?.role === "teacher";

  useEffect(() => {
    if (!currentSchool?._id || !currentUser?._id) return;
    setCollapsed(readCollapsed(currentSchool._id, currentUser._id));
  }, [currentSchool?._id, currentUser?._id]);

  useEffect(() => subscribeGoalSidebarPrefs(() => setPrefsTick((n) => n + 1)), []);
  useEffect(
    () => subscribeGoalsCacheInvalidation(() => setDataTick((n) => n + 1)),
    []
  );

  // 데이터 로드 — 선택(prefs) 변경과는 분리
  useEffect(() => {
    if (
      !currentSchool?._id ||
      currentSchool.goalsEnabled === false ||
      !currentUser?._id ||
      !seasonId
    ) {
      setAllItems([]);
      setItemOrder([]);
      return;
    }

    let cancelled = false;
    setAllItems((prev) => (prev?.length ? prev : null)); // 읽는 동안에는 보이던 목록을 두고, 없으면 「없음」이라고 하지 않는다
    const key = goalsCacheKey(
      currentSchool._id,
      seasonId,
      currentUser._id
    );

    const load = async () => {
      try {
        const [meRes, courses] = await Promise.all([
          getGoalsCached(key, () =>
            GoalAPI.RGoalMe({
              query: {
                school: currentSchool._id,
                season: seasonId,
              },
            })
          ),
          Promise.all([
            SyllabusAPI.RSyllabuses({
              query: { season: seasonId, student: currentUser._id },
            }),
            SyllabusAPI.RSyllabuses({
              query: { season: seasonId, user: currentUser._id },
            }),
            SyllabusAPI.RSyllabuses({
              query: { season: seasonId, teacher: currentUser._id },
            }),
          ]),
        ]);

        if (cancelled) return;

        const d = meRes.display || {};
        const [
          { enrollments: enrolled, syllabuses: syllabusesEnrolled },
          { syllabuses: created },
          { syllabuses: mentoring },
        ] = courses;

        for (const syllabus of syllabusesEnrolled) {
          const idx = _.findIndex(enrolled, { syllabus: syllabus._id });
          if (idx !== -1) enrolled[idx].count = syllabus.count;
        }

        let enrolledEval: any[] = [];
        if (d.enrolled !== false && currentSeason?.formEvaluation?.length) {
          const { enrollments } =
            await EnrollmentAPI.REnrollmentsWithEvaluation({
              query: {
                school: currentRegistration?.school || currentSchool._id,
                student: currentUser._id,
              },
            });
          enrolledEval = enrollments;
        }

        let mentoringEvalCounts: {
          label: string;
          filled: number;
          total: number;
        }[] = [];
        if (
          isTeacher &&
          d.mentoring !== false &&
          mentoring.length > 0 &&
          currentSeason?.formEvaluation?.length
        ) {
          const results = await Promise.all(
            mentoring.map((course: any) =>
              EnrollmentAPI.REnrollmentsWithEvaluation({
                query: { syllabus: course._id },
              })
            )
          );
          mentoringEvalCounts = aggregateMentoringEvaluationCounts({
            formEvaluation: currentSeason.formEvaluation,
            enrollmentResults: results,
          });
        }

        if (cancelled) return;

        const sections: {
          key: string;
          items: TSummaryItem[];
        }[] = [];

        const pushSection = (key: string, raw: TSummaryItem[]) => {
          const items = filterAndApplyTargets(d, key, withItemIds(key, raw));
          if (items.length > 0) sections.push({ key, items });
        };

        if (d.enrolled !== false) {
          pushSection(
            "enrolled",
            computeEnrolledSummary({
              courseList: enrolled,
              formEvaluation: currentSeason?.formEvaluation ?? [],
              evaluationData: enrolledEval,
              maxCredit: currentSeason?.maxCredit ?? 0,
              minCredit: currentSeason?.minCredit ?? 0,
            })
          );
        }
        if (isTeacher && d.created !== false) {
          pushSection("created", computeCreatedSummary(created));
        }
        if (isTeacher && d.mentoring !== false) {
          pushSection(
            "mentoring",
            appendEvaluationSummary(
              computeMentoringBaseSummary(mentoring),
              mentoringEvalCounts,
              "mentoring"
            )
          );
        }
        if (d.archive !== false && meRes.archive) {
          pushSection("archive", computeArchiveSummary(meRes.archive));
        }
        if (d.board !== false && currentSchool.boardEnabled !== false) {
          pushSection("board", computeBoardSummary(meRes.board));
        }

        const nextItems = sections.flatMap((s) =>
          s.items.map((item) => {
            const kind = goalItemKind(s.key);
            const remaining = remainingOf(item);
            return {
              id: item.id as string,
              label: item.label,
              value: item.value,
              current: item.current,
              total: item.total,
              remaining,
              kind,
              href: hrefForGoalItem({
                sectionKey: s.key,
                itemId: item.id,
                label: item.label,
                boardId: item.meta?.boardId,
              }),
            } satisfies TGoalSidebarChip;
          })
        );

        if (!cancelled) {
          setAllItems(nextItems);
          setItemOrder(meRes.display?.itemOrder || []);
        }
      } catch {
        if (!cancelled) {
          setAllItems([]);
          setItemOrder([]);
        }
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [
    currentSchool?._id,
    currentSchool?.goalsEnabled,
    currentSchool?.boardEnabled,
    currentUser?._id,
    seasonId,
    isTeacher,
    dataTick,
    currentSeason?._id,
    currentSeason?.formEvaluation,
    currentSeason?.maxCredit,
    currentSeason?.minCredit,
  ]);

  // 사이드바 선택·학교 순서만 반영 (네트워크 재요청 없음)
  const chips = useMemo(() => {
    if (!allItems || !currentSchool?._id || !currentUser?._id) return [];
    const allIds = allItems.map((i) => i.id).filter((id): id is string => !!id);
    const selected = new Set(
      visibleGoalItemIds(allIds, readHiddenGoalItemIds(currentSchool._id, currentUser._id, allIds))
    );
    return sortByItemOrder(allItems.filter((i) => i.id && selected.has(i.id)), itemOrder);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- prefsTick: 고른 항목은 브라우저에 있어 바뀐 것을 이 수로 안다
  }, [allItems, itemOrder, prefsTick, currentSchool?._id, currentUser?._id]);

  const totalRemaining = useMemo(
    () => chips.filter((c) => c.id !== BOARD_TOTAL_ITEM_ID || !chips.some((o) => o.kind === "board" && o.id !== BOARD_TOTAL_ITEM_ID)).reduce((sum, c) => sum + (c.remaining || 0), 0), // 합계 줄과 활동 줄을 두 번 세지 않는다(#2633)
    [chips]
  );

  const labels = useMemo(() => goalChipLabels(chips), [chips]);

  const mode = goalsSidebarMode({
    schoolId: currentSchool?._id,
    goalsEnabled: currentSchool?.goalsEnabled,
    auth: currentUser?.auth,
    user: currentUser,
  });

  /** 목표를 켠 학교에서 아직 읽는 중. 이때 「표시할 항목이 없습니다」라고 하면 틀린 말이 된다 */
  const isLoading = mode !== "disabled" && allItems === null;

  const goGoals = () => {
    navigate("/goals");
    onNavigate?.();
  };

  const goPrimary = () => {
    if (mode === "disabled" && currentSchool?._id) {
      navigate(schoolGoalsSettingsPath(currentSchool._id));
      onNavigate?.();
      return;
    }
    goGoals();
  };

  const toggleCollapsed = () => {
    if (!currentSchool?._id || !currentUser?._id) return;
    const next = !collapsed;
    setCollapsed(next);
    writeCollapsed(currentSchool._id, currentUser._id, next);
  };

  if (mode === "hidden") {
    return null;
  }

  const primaryTitle = mode === "disabled" ? i18n.t("common:shell.goals.setup") : i18n.t("common:shell.goals.title");
  const allTitle =
    mode === "disabled" ? i18n.t("common:shell.goals.reEnable") : i18n.t("common:shell.goals.viewAll");

  if (!open) {
    return (
      <div
        className={style.goals_collapsed}
        onClick={goPrimary}
        title={primaryTitle}
        aria-label={totalRemaining > 0 ? `${primaryTitle} ${totalRemaining}` : primaryTitle}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            goPrimary();
          }
        }}
      >
        <span className={style.goals_collapsed_ring}>
          <Svg type="analyze" />
          {totalRemaining > 0 && (
            <span className={style.goals_collapsed_badge}>{totalRemaining}</span>
          )}
        </span>
      </div>
    );
  }

  return (
    <div className={`${style.goals_widget} ${!collapsed && chips.length > ROWS_ALWAYS_SHOWN ? style.goals_widget_flexible : ""}`}>
      <div className={style.goals_widget_header}>
        <button
          type="button"
          className={style.goals_widget_title}
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          title={collapsed ? i18n.t("common:shell.goals.expand") : i18n.t("common:shell.goals.collapse")}
        >
          <span className={style.goals_widget_title_left}>
            <Svg type={collapsed ? "chevronRight" : "chevronDown"} />
            <span>{i18n.t("common:shell.goals.title")}</span>
          </span>
          {mode === "disabled" ? (
            <span className={style.goals_widget_count_muted}>{i18n.t("common:shell.goals.off")}</span>
          ) : totalRemaining > 0 ? (
            <span className={style.goals_widget_count}>{totalRemaining}</span>
          ) : (
            !isLoading && <span className={style.goals_widget_count_muted}>{chips.length}</span>
          )}
        </button>
        <button
          type="button"
          className={style.goals_widget_all}
          onClick={goPrimary}
          title={allTitle}
          aria-label={allTitle}
        >
          <Svg type="openInNew" />
        </button>
      </div>
      {!collapsed && !isLoading && chips.length === 0 && (
        <div className={style.goals_empty}>
          <p className={style.goals_empty_text}>
            {mode === "disabled"
              ? i18n.t("common:shell.goals.hidden")
              : i18n.t("common:shell.goals.empty")}
          </p>
          <button
            type="button"
            className={style.goals_empty_btn}
            onClick={goPrimary}
          >
            {mode === "disabled" ? i18n.t("common:shell.goals.reEnableShort") : i18n.t("common:shell.goals.pick")}
          </button>
        </div>
      )}
      {!collapsed && chips.length > 0 && (
        <div className={style.goals_list}>
          {chips.map((c) => {
            const hasBar = c.total != null && c.total > 0;
            const valueText =
              hasBar && c.current != null && c.total != null
                ? `${c.current}/${c.total}`
                : goalItemValue(c.value);
            const label = labels.get(c.id) ?? c.label;
            const remaining = c.remaining ?? 0;
            return (
              <button
                type="button"
                key={c.id}
                className={`${style.goals_row} ${kindClass(c.kind)}`}
                onClick={() => {
                  navigate(c.href);
                  onNavigate?.();
                }}
                title={`${label} ${valueText}`}
              >
                <span className={style.goals_row_main}>
                  <span className={style.goals_row_label_wrap}>
                    <span className={style.goals_row_label}>{label}</span>
                    {remaining > 0 && (
                      <span className={style.goals_row_badge}>{remaining}</span>
                    )}
                  </span>
                  <span className={style.goals_row_value}>{valueText}</span>
                </span>
                {hasBar && (
                  <span className={style.goals_row_track}>
                    <span
                      className={style.goals_row_fill}
                      style={{ width: `${ratioPct(c)}%` }}
                    />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default GoalsSidebarWidget;
