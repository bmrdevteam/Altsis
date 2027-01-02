/**
 * @file Courses Index Page
 * @page 수업 페이지
 * @description 시간표, 수강 현황, 개설 수업, 담당 수업
 *
 * @author jessie129j <jessie129j@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */
import i18n from "i18n";
import { useEffect, useMemo, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAppPrefix } from "hooks/useAppPrefix";
import { useAuth } from "contexts/authContext";

import style from "style/pages/enrollment.module.scss";

import _ from "lodash";
import Loading from "components/loading/Loading";
import Tab from "components/tab/Tab";

import TimeTable from "./tab/TimeTableTab";
import EnrolledCourseList from "./tab/Enrolled/List";
import CreatedCourseList from "./tab/Created/List";
import MentoringCourseList from "./tab/Mentoring/List";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useRegisterAlterCourseList from "hooks/useRegisterAlterCourseList";
import { countAttentionCourseTodos } from "./groupCourseTodos";
import { useCourseTodos } from "./useCourseTodos";
import { TabItem } from "components/tab/tabItems";
import { COURSE_LIST_TAB, COURSE_LIST_TAB_LEGACY_NAME, TCourseListTab, courseListTabOfHash } from "./courseTabKeys";
import { courseListAlterLabel, courseListAlterScopeNote } from "./courseAlterText";
import { isParentAccount } from "utils/duty";
import { seasonStatus } from "utils/seasonStatus";
import { timetableCourses } from "./courseTimetable";

type Props = {};

const Course = (props: Props) => {
  const navigate = useAppNavigate();
  const location = useLocation();
  const { SyllabusAPI } = useAPIv2();

  const { currentSeason, currentUser, currentRegistration } = useAuth();
  const seasonState = seasonStatus(currentRegistration, currentSeason);
  // 시간표 양식을 정하지 않은 학기에는 시간표 탭만 없다. 나머지 탭은 양식 없이도 그린다.
  const hasTimetable = seasonState === "ready" && !!currentSeason.formTimetable;
  // 처음 여는 탭: 시간표가 없는 학기의 교사에게는 비어 있기 쉬운 「수강 현황」 대신 담당 수업을 연다
  const firstTab = hasTimetable
    ? COURSE_LIST_TAB.timetable
    : currentRegistration?.role === "teacher"
    ? COURSE_LIST_TAB.mentoring
    : COURSE_LIST_TAB.enrolled;
  const {
    items: courseTodoItems,
    evaluationBySyllabusId,
    refresh: refreshCourseTodos,
  } = useCourseTodos();

  /** 사이드바 course-todos count와 동일 규칙(평가중·승인만) */
  const tabBadges = useMemo(() => {
    const mentoring = countAttentionCourseTodos(
      courseTodoItems,
      "mentoring"
    );
    const created = countAttentionCourseTodos(courseTodoItems, "created");
    const badges: Record<string, number> = {};
    if (mentoring > 0) badges[COURSE_LIST_TAB.mentoring] = mentoring;
    if (created > 0) badges[COURSE_LIST_TAB.created] = created;
    return badges;
  }, [courseTodoItems]);

  /**
   * 배지는 탭의 수업 수가 아니라 확인할 일이 있는 수업 수다(#783: 「개설 수업 4」를 개설 수업 4개로 읽음).
   * 숫자만으로는 헤더의 「개설 수업 7개」와 달라 보이므로, 무엇을 세는지 배지에 적는다.
   */
  const tabBadgeTitles = useMemo(() => {
    const titles: Record<string, string> = {};
    for (const [tab, n] of Object.entries(tabBadges)) {
      titles[tab] = i18n.t(n === 1 ? "courses:listTab.badgeTitleOne" : "courses:listTab.badgeTitleMany", { n });
    }
    return titles;
  }, [tabBadges]);

  const [enrolledCourseList, setEnrolledCourseList] = useState<any[]>([]);
  const [createdCourseList, setCreatedCourseList] = useState<any[]>([]);
  const [mentoringCourseList, setMentoringCourseList] = useState<any[]>([]);

  /** 수업을 다 읽은 학기 등록. 그 전에는 「0개」·빈 표 대신 기다리는 화면을 보인다 */
  const [loadedRegistration, setLoadedRegistration] = useState<string>();
  const isLoaded = loadedRegistration === currentRegistration?._id;

  const updateCourses = async () => {
    const [
      { enrollments: enrolled, syllabuses: syllabusesEnrolled },
      { syllabuses: created },
      { syllabuses: mentoring },
    ] = await Promise.all([
      SyllabusAPI.RSyllabuses({
        query: {
          season: currentRegistration.season,
          student: currentUser._id,
        },
      }),
      SyllabusAPI.RSyllabuses({
        query: {
          season: currentRegistration.season,
          user: currentUser._id,
        },
      }),
      SyllabusAPI.RSyllabuses({
        query: {
          season: currentRegistration.season,
          teacher: currentUser._id,
        },
      }),
    ]);
    for (let syllabus of syllabusesEnrolled) {
      const idx = _.findIndex(enrolled, { syllabus: syllabus._id });
      if (idx !== -1) {
        enrolled[idx].count = syllabus.count;
      }
    }

    setEnrolledCourseList(enrolled);
    setCreatedCourseList(created);
    setMentoringCourseList(mentoring);
    refreshCourseTodos();
  };

  useEffect(() => {
    if (!currentRegistration) {
      alert(i18n.t("courses:c.noSeason"));
      navigate("/", { replace: true });
    } else {
      const { _id } = currentRegistration;
      updateCourses()
        .catch(ALERT_ERROR)
        .finally(() => setLoadedRegistration(_id));
    }
  }, [currentRegistration]);

  const activeTab = useMemo(
    () => {
      const tab = courseListTabOfHash(location.hash);
      return !tab || (tab === COURSE_LIST_TAB.timetable && !hasTimetable) ? firstTab : tab;
    },
    [location.hash, hasTimetable, firstTab]
  );

  const seasonLabel =
    currentRegistration?.year && currentRegistration?.term
      ? `${currentRegistration.year} ${currentRegistration.term}`
      : "";

  /** 탭에 불러온 수업 목록 (Alter 근거) */
  const coursesForAlter = useMemo(() => {
    if (activeTab === COURSE_LIST_TAB.mentoring) return mentoringCourseList;
    if (activeTab === COURSE_LIST_TAB.created) return createdCourseList;
    return enrolledCourseList;
  }, [
    activeTab,
    mentoringCourseList,
    createdCourseList,
    enrolledCourseList,
  ]);

  useRegisterAlterCourseList({
    enabled: seasonState === "ready" && isLoaded,
    label: courseListAlterLabel(activeTab),
    scopeNote: courseListAlterScopeNote(activeTab, enrolledCourseList.length),
    seasonLabel,
    getCourses: () => coursesForAlter,
    getEnrolledIds: () =>
      enrolledCourseList.map((c) => String(c._id || "")).filter(Boolean),
  });

  // 키는 주소·비교용(courseTabKeys.ts), 이름은 사전에서. legacy는 예전 주소의 해시 이름.
  const tabItem = (key: TCourseListTab, element: JSX.Element): TabItem => ({
    key,
    label: i18n.t(`courses:listTab.${key}`),
    element,
    legacy: [COURSE_LIST_TAB_LEGACY_NAME[key]],
  });

  const items = (): TabItem[] => [
    ...(hasTimetable
      ? [tabItem(COURSE_LIST_TAB.timetable, <TimeTable courseList={timetableCourses(enrolledCourseList, mentoringCourseList)} />)]
      : []),
    tabItem(
      COURSE_LIST_TAB.enrolled,
      <EnrolledCourseList
        courseList={enrolledCourseList}
        updateCourses={updateCourses}
        evaluationBySyllabusId={evaluationBySyllabusId}
      />
    ),
    tabItem(
      COURSE_LIST_TAB.created,
      <CreatedCourseList
        courseList={createdCourseList}
        evaluationBySyllabusId={evaluationBySyllabusId}
      />
    ),
    ...(currentRegistration.role === "teacher"
      ? [
          tabItem(
            COURSE_LIST_TAB.mentoring,
            <MentoringCourseList
              courseList={mentoringCourseList}
              updateCourses={updateCourses}
              evaluationBySyllabusId={evaluationBySyllabusId}
            />
          ),
        ]
      : []),
  ];

  return (
    <>
      <div className={style.section}>
        {seasonState === "ready" && isLoaded && (
          <Tab items={items()} defaultTab={firstTab} badges={tabBadges} badgeTitles={tabBadgeTitles} />
        )}
        {(seasonState === "loading" || (seasonState === "ready" && !isLoaded)) && <Loading height={"calc(100vh - 55px)"} />}
      </div>
    </>
  );
};

/** 이 화면은 내 수업이다. 학부모에게는 내 수업이 없으므로 어디에서 오든 메뉴와 같은 전체 목록으로 연다. */
const CourseHome = () => {
  const { currentUser, currentRegistration } = useAuth();
  const prefix = useAppPrefix();
  if (isParentAccount(currentUser) || currentRegistration?.role === "parent") return <Navigate to={`${prefix}/courses/list`} replace />;
  return <Course />;
};

export default CourseHome;
