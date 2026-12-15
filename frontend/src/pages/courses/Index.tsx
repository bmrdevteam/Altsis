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
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";

import style from "style/pages/enrollment.module.scss";

import _ from "lodash";
import Tab from "components/tab/Tab";

import TimeTable from "./tab/TimeTableTab";
import EnrolledCourseList from "./tab/Enrolled/List";
import CreatedCourseList from "./tab/Created/List";
import MentoringCourseList from "./tab/Mentoring/List";
import useAPIv2 from "hooks/useAPIv2";
import useRegisterAlterCourseList from "hooks/useRegisterAlterCourseList";
import { countAttentionCourseTodos } from "./groupCourseTodos";
import { useCourseTodos } from "./useCourseTodos";

type Props = {};

const Course = (props: Props) => {
  const navigate = useAppNavigate();
  const location = useLocation();
  const { SyllabusAPI } = useAPIv2();

  const { currentSeason, currentUser, currentRegistration } = useAuth();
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
    if (mentoring > 0) badges["담당 수업"] = mentoring;
    if (created > 0) badges["개설 수업"] = created;
    return badges;
  }, [courseTodoItems]);

  /**
   * 배지는 탭의 수업 수가 아니라 확인할 일이 있는 수업 수다(#783: 「개설 수업 4」를 개설 수업 4개로 읽음).
   * 숫자만으로는 헤더의 「개설 수업 7개」와 달라 보이므로, 무엇을 세는지 배지에 적는다.
   */
  const tabBadgeTitles = useMemo(() => {
    const titles: Record<string, string> = {};
    for (const [tab, n] of Object.entries(tabBadges)) {
      titles[tab] = `확인할 일이 있는 수업 ${n}개(승인 대기·평가 중)`;
    }
    return titles;
  }, [tabBadges]);

  const [enrolledCourseList, setEnrolledCourseList] = useState<any[]>([]);
  const [createdCourseList, setCreatedCourseList] = useState<any[]>([]);
  const [mentoringCourseList, setMentoringCourseList] = useState<any[]>([]);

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
      alert("등록된 학기가 없습니다.");
      navigate("/");
    } else {
      updateCourses();
    }
  }, [currentRegistration]);

  const activeTab = useMemo(() => {
    const fromHash = decodeURIComponent(
      (location.hash || "").replace(/^#/, "")
    ).trim();
    return fromHash || "시간표";
  }, [location.hash]);

  const seasonLabel =
    currentRegistration?.year && currentRegistration?.term
      ? `${currentRegistration.year} ${currentRegistration.term}`
      : "";

  /** 탭에 불러온 수업 목록 (Alter 근거) */
  const coursesForAlter = useMemo(() => {
    if (activeTab === "담당 수업") return mentoringCourseList;
    if (activeTab === "개설 수업") return createdCourseList;
    if (activeTab === "수강 현황") return enrolledCourseList;
    return enrolledCourseList;
  }, [
    activeTab,
    mentoringCourseList,
    createdCourseList,
    enrolledCourseList,
  ]);

  const alterLabel =
    activeTab === "담당 수업"
      ? "담당 수업"
      : activeTab === "개설 수업"
        ? "개설 수업"
        : activeTab === "수강 현황"
          ? "수강 현황"
          : "시간표·수강 수업";

  // 담당·개설 수업의 요일·교시는 수업 자체의 시간이다. 시간표 탭(수강 수업만)과 대조해 "0개"라고 단정하지 않게(#704 재검증:
  // 캘린더에는 같은 교시에 담당 수업 일정이 있는데 "시간표에 들어간 것 0개").
  const TAUGHT_TIME_NOTE =
    "줄마다 적힌 요일·교시가 그 수업의 시간입니다. 수업 > 시간표 탭은 내가 수강생으로 등록한 수업만 그려 담당 수업이 빠질 수 있고, 캘린더에는 담당 수업이 같은 요일·교시에 수업 일정으로 나옵니다. 시간표에 없다고 말하려면 어느 화면 기준인지 밝히고 캘린더에는 있다는 것도 함께 말하세요.";

  // 시간표 탭은 내가 수강생으로 등록한 수업만 그린다. 담당(멘토) 수업과 섞으면
  // "배정 1개"와 "5개 모두 미배정"이 한 답에 같이 나온다(이슈 #704). 그려진 수 N을 화면이 세어 싣고,
  // 담당 수업 시간은 기준을 밝혀 말하게 한다(#704 12-15 재시험: teacher03이 「시간표상 월5 배정」 뒤 「0개」로 뒤집힘).
  const alterScopeNote =
    activeTab === "담당 수업"
      ? `내가 담당 교사(멘토)로 맡은 수업입니다. ${TAUGHT_TIME_NOTE}`
      : activeTab === "개설 수업"
        ? `내가 개설(작성)한 수업입니다. 담당 교사는 줄마다 따로 적혀 있습니다. ${TAUGHT_TIME_NOTE}`
        : `내가 수강생으로 등록한 수업만입니다. 이 시간표 탭에 그려진 수업은 ${enrolledCourseList.length}개이고, 내가 담당하는 수업은 이 탭에 그려지지 않습니다(담당 수업 탭에 있음). 담당 수업의 요일·교시를 말할 때는 「담당 수업 목록 기준」이라고 밝히고, 이 시간표 탭에 배정되어 있다거나 들어가 있다고 말하지 마세요. 같은 질문을 다시 받아도 이 두 기준을 나눠 같은 결론으로 답하세요.`;

  useRegisterAlterCourseList({
    enabled: !!currentRegistration && !!currentSeason?.formTimetable,
    label: alterLabel,
    scopeNote: alterScopeNote,
    seasonLabel,
    getCourses: () => coursesForAlter,
    getEnrolledIds: () =>
      enrolledCourseList.map((c) => String(c._id || "")).filter(Boolean),
  });

  const items = () => {
    if (currentRegistration.role === "teacher")
      return {
        시간표: <TimeTable courseList={enrolledCourseList} />,
        "수강 현황": (
          <EnrolledCourseList
            courseList={enrolledCourseList}
            updateCourses={updateCourses}
            evaluationBySyllabusId={evaluationBySyllabusId}
          />
        ),
        "개설 수업": (
          <CreatedCourseList
            courseList={createdCourseList}
            evaluationBySyllabusId={evaluationBySyllabusId}
          />
        ),
        "담당 수업": (
          <MentoringCourseList
            courseList={mentoringCourseList}
            updateCourses={updateCourses}
            evaluationBySyllabusId={evaluationBySyllabusId}
          />
        ),
      };
    return {
      시간표: <TimeTable courseList={enrolledCourseList} />,
      "수강 현황": (
        <EnrolledCourseList
          courseList={enrolledCourseList}
          updateCourses={updateCourses}
          evaluationBySyllabusId={evaluationBySyllabusId}
        />
      ),
      "개설 수업": (
        <CreatedCourseList
          courseList={createdCourseList}
          evaluationBySyllabusId={evaluationBySyllabusId}
        />
      ),
    };
  };

  return (
    <>
      <div className={style.section}>
        {currentSeason?.formTimetable ? (
          <Tab items={items()} badges={tabBadges} badgeTitles={tabBadgeTitles} />
        ) : (
          <></>
        )}
      </div>
    </>
  );
};

export default Course;
