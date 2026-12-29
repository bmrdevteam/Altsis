import i18n from "i18n";
import Loading from "components/loading/Loading";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import _ from "lodash";
import { useEffect, useMemo, useState } from "react";
import { TGoalsMe } from "types/goals";
import {
  appendEvaluationSummary,
  computeArchiveSummary,
  computeBoardSummary,
  computeCreatedSummary,
  computeEnrolledSummary,
  computeMentoringBaseSummary,
  TSummaryItem,
  aggregateMentoringEvaluationCounts,
  withItemIds,
} from "utils/computeCourseSummaries";
import { filterAndApplyTargets } from "./goalItemCatalog";
import { goalItemLabel, goalItemValue } from "./goalItemLabel";
import { COURSE_LIST_TAB, courseListPath } from "pages/courses/courseTabKeys";
import { BOARD_LIST_TAB } from "pages/boards/boardListTabs";
import {
  getGoalsCached,
  goalsCacheKey,
  subscribeGoalsCacheInvalidation,
} from "./goalsCache";
import {
  nextHiddenGoalItemIds,
  readHiddenGoalItemIds,
  visibleGoalItemIds,
  writeHiddenGoalItemIds,
} from "./goalSidebarPrefs";
import {
  canManageSchoolGoals,
  isGoalsFeatureEnabled,
  schoolGoalsSettingsPath,
} from "./goalSidebarVisibility";
import style from "./goals.module.scss";

type Section = {
  key: string;
  title: string;
  href: string;
  items: TSummaryItem[];
};

const ratioPct = (item: TSummaryItem) => {
  if (item.total == null || item.total <= 0 || item.current == null) return 0;
  return Math.min(100, Math.round((item.current / item.total) * 100));
};

const GoalsDashboard = () => {
  const { GoalAPI, SyllabusAPI, EnrollmentAPI } = useAPIv2();
  const { currentSchool, currentSeason, currentRegistration, currentUser } = useAuth();
  const navigate = useAppNavigate();
  const isModernStyle = useTheme().designStyle === "modern";

  const seasonId =
    currentRegistration?.season || currentSeason?._id || undefined;
  const isTeacher = currentRegistration?.role === "teacher";
  const goalsOn = isGoalsFeatureEnabled(currentSchool?.goalsEnabled, currentUser);

  const [me, setMe] = useState<TGoalsMe | null>(null);
  const [enrolledList, setEnrolledList] = useState<any[]>([]);
  const [createdList, setCreatedList] = useState<any[]>([]);
  const [mentoringList, setMentoringList] = useState<any[]>([]);
  const [enrolledEval, setEnrolledEval] = useState<any[]>([]);
  const [mentoringEvalCounts, setMentoringEvalCounts] = useState<
    { label: string; filled: number; total: number }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dataTick, setDataTick] = useState(0);

  const cacheKey =
    currentSchool?._id && currentUser?._id
      ? goalsCacheKey(currentSchool._id, seasonId, currentUser._id)
      : "";

  useEffect(
    () => subscribeGoalsCacheInvalidation(() => setDataTick((n) => n + 1)),
    []
  );

  useEffect(() => {
    if (
      !currentSchool?._id ||
      !goalsOn ||
      !currentUser?._id ||
      !seasonId
    ) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const load = async () => {
      try {
        const [meRes, courses] = await Promise.all([
          getGoalsCached(cacheKey, () =>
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

        const [
          { enrollments: enrolled, syllabuses: syllabusesEnrolled },
          { syllabuses: created },
          { syllabuses: mentoring },
        ] = courses;

        for (const syllabus of syllabusesEnrolled) {
          const idx = _.findIndex(enrolled, { syllabus: syllabus._id });
          if (idx !== -1) {
            enrolled[idx].count = syllabus.count;
          }
        }

        setMe(meRes);
        setEnrolledList(enrolled);
        setCreatedList(created);
        setMentoringList(mentoring);

        if (
          meRes.display?.enrolled !== false &&
          currentSeason?.formEvaluation?.length
        ) {
          const { enrollments } =
            await EnrollmentAPI.REnrollmentsWithEvaluation({
              query: {
                school: currentRegistration?.school || currentSchool._id,
                student: currentUser._id,
              },
            });
          if (!cancelled) setEnrolledEval(enrollments);
        }

        if (
          isTeacher &&
          meRes.display?.mentoring !== false &&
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
          if (!cancelled) {
            setMentoringEvalCounts(
              aggregateMentoringEvaluationCounts({
                formEvaluation: currentSeason.formEvaluation,
                enrollmentResults: results,
              })
            );
          }
        }
      } catch (err) {
        if (!cancelled) ALERT_ERROR(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [
    currentSchool?._id,
    goalsOn,
    currentUser?._id,
    seasonId,
    isTeacher,
    dataTick,
    currentSeason?._id,
    currentSeason?.formEvaluation,
    currentSeason?.maxCredit,
    currentSeason?.minCredit,
  ]);

  const sections: Section[] = useMemo(() => {
    if (!me) return [];
    const d = me.display || {};
    const list: Section[] = [];

    const pushIfItems = (
      key: string,
      title: string,
      href: string,
      items: TSummaryItem[]
    ) => {
      const filtered = filterAndApplyTargets(
        d,
        key,
        withItemIds(key, items)
      );
      if (filtered.length === 0) return;
      list.push({ key, title, href, items: filtered });
    };

    if (d.enrolled !== false) {
      pushIfItems(
        "enrolled",
        i18n.t("pages:goals.sec.enrolled"),
        courseListPath(COURSE_LIST_TAB.enrolled),
        computeEnrolledSummary({
          courseList: enrolledList,
          formEvaluation: currentSeason?.formEvaluation ?? [],
          evaluationData: enrolledEval,
          maxCredit: currentSeason?.maxCredit ?? 0,
          minCredit: currentSeason?.minCredit ?? 0,
        })
      );
    }

    if (isTeacher && d.created !== false) {
      pushIfItems(
        "created",
        i18n.t("pages:goals.sec.created"),
        courseListPath(COURSE_LIST_TAB.created),
        computeCreatedSummary(createdList)
      );
    }

    if (isTeacher && d.mentoring !== false) {
      pushIfItems(
        "mentoring",
        i18n.t("pages:goals.sec.mentoring"),
        courseListPath(COURSE_LIST_TAB.mentoring),
        appendEvaluationSummary(
          computeMentoringBaseSummary(mentoringList),
          mentoringEvalCounts
        )
      );
    }

    if (d.archive !== false && me.archive) {
      pushIfItems(
        "archive",
        i18n.t("pages:goals.sec.archive"),
        "/myArchive",
        computeArchiveSummary(me.archive)
      );
    }

    if (d.board !== false && currentSchool?.boardEnabled !== false) {
      pushIfItems(
        "board",
        i18n.t("pages:goals.sec.board"),
        `/boards#${BOARD_LIST_TAB.todos}`,
        computeBoardSummary(me.board)
      );
    }

    return list;
  }, [
    me,
    enrolledList,
    createdList,
    mentoringList,
    enrolledEval,
    mentoringEvalCounts,
    isTeacher,
    currentSeason,
    currentSchool?.boardEnabled,
  ]);

  const allItemIds = useMemo(
    () =>
      sections.flatMap((s) =>
        s.items.map((i) => i.id).filter((id): id is string => !!id)
      ),
    [sections]
  );

  useEffect(() => {
    if (!currentSchool?._id || !currentUser?._id || allItemIds.length === 0) {
      return;
    }
    setSelectedIds(visibleGoalItemIds(allItemIds, readHiddenGoalItemIds(currentSchool._id, currentUser._id, allItemIds)));
  }, [currentSchool?._id, currentUser?._id, allItemIds.join("|")]);

  const toggleItem = (id: string) => {
    if (!currentSchool?._id || !currentUser?._id) return;
    setSelectedIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      const oldHidden = readHiddenGoalItemIds(currentSchool._id, currentUser._id, allItemIds);
      writeHiddenGoalItemIds(currentSchool._id, currentUser._id, nextHiddenGoalItemIds(oldHidden, allItemIds, next));
      return next;
    });
  };

  if (currentSchool && !goalsOn) {
    const showSettings =
      canManageSchoolGoals(currentUser?.auth, currentUser, currentSchool._id) &&
      !!currentSchool._id;
    return (
      <div className={style.page}>
        <div className={style.header}>
          <h1 className={style.title}>{i18n.t("pages:goals.title")}</h1>
        </div>
        <div className={style.empty}>
          {i18n.t(currentUser?.isParent ? "pages:goals.notForParents" : "pages:goals.disabled")}
          {showSettings && (
            <button
              type="button"
              className={style.emptyAction}
              onClick={() =>
                navigate(schoolGoalsSettingsPath(currentSchool._id))
              }
            >
              {i18n.t("pages:goals.enableInSettings")}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (loading) return <Loading />;

  if (!currentRegistration) {
    return (
      <div className={style.page}>
        <div className={style.header}>
          <h1 className={style.title}>{i18n.t("pages:goals.title")}</h1>
        </div>
        <div className={style.empty}>{i18n.t("pages:goals.noSeason")}</div>
      </div>
    );
  }

  const warningCount = sections.reduce(
    (n, s) => n + s.items.filter((i) => i.warning).length,
    0
  );

  return (
    <div className={style.page}>
      {isModernStyle ? (
        <div className={style.hero}>
          <div className={style.heroEyebrow}>{i18n.t("pages:goals.eyebrow")}</div>
          <h1 className={style.heroTitle}>{i18n.t("pages:goals.title")}</h1>
          <p className={style.heroDescription}>
            {i18n.t("pages:goals.desc")}
          </p>
          <div className={style.heroMeta}>
            <span className={style.heroChip}>{i18n.t(allItemIds.length === 1 ? "pages:goals.itemsNOne" : "pages:goals.itemsNMany", { n: allItemIds.length })}</span>
            {allItemIds.length > 0 && (
              <span className={style.heroChip}>
                {i18n.t("pages:goals.sidebarOf", { n: selectedIds.length, total: allItemIds.length })}
              </span>
            )}
            {warningCount > 0 && (
              <span className={`${style.heroChip} ${style.heroChipWarning}`}>
                {i18n.t("pages:goals.needsCheck", { n: warningCount })}
              </span>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className={style.header}>
            <h1 className={style.title}>{i18n.t("pages:goals.title")}</h1>
            {allItemIds.length > 0 && (
              <span className={style.selectedCount}>
                {i18n.t("pages:goals.sidebarOf", { n: selectedIds.length, total: allItemIds.length })}
              </span>
            )}
          </div>
          <p className={style.description}>
            {i18n.t("pages:goals.desc")}
          </p>
        </>
      )}

      {sections.length === 0 ? (
        <div className={style.empty}>{i18n.t("pages:goals.empty")}</div>
      ) : (
        sections.map((section) => (
          <section key={section.key} className={style.sectionCard}>
            <button
              type="button"
              className={style.sectionTitleBtn}
              onClick={() => navigate(section.href)}
            >
              <span className={style.sectionTitleText}>{section.title}</span>
              <span className={style.sectionLinkHint}>{i18n.t("pages:goals.shortcut")}</span>
            </button>
            <div className={style.itemGrid}>
              {section.items.map((item) => {
                const id = item.id || `${section.key}:${item.label}`;
                const selected = selectedIds.includes(id);
                const hasBar = item.total != null && item.total > 0;
                const pct = ratioPct(item);
                return (
                  <button
                    type="button"
                    key={id}
                    className={`${style.itemCard}${
                      selected ? ` ${style.itemCardSelected}` : ""
                    }${item.warning ? ` ${style.itemCardWarning}` : ""}`}
                    onClick={() => toggleItem(id)}
                    aria-pressed={selected}
                    title={
                      selected
                        ? i18n.t("pages:goals.hide")
                        : i18n.t("pages:goals.show")
                    }
                  >
                    <div className={style.itemHeader}>
                      <span className={style.itemLabel}>{goalItemLabel(id, item.label)}</span>
                      <span className={style.itemCheck} aria-hidden />
                    </div>
                    {hasBar && item.current != null && item.total != null ? (
                      <>
                        <span
                          className={`${style.itemValue} ${style.itemValueRatio}`}
                        >
                          {item.current}
                          <span className={style.slash}>/</span>
                          {item.total}
                        </span>
                        <div className={style.barMeta}>
                          <div className={style.barTrack} style={{ flex: 1 }}>
                            <div
                              className={style.barFill}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className={style.barPct}>{pct}%</span>
                        </div>
                      </>
                    ) : (
                      <span className={style.itemValue}>{goalItemValue(item.value)}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
};

export default GoalsDashboard;
