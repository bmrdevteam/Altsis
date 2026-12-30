import i18n from "i18n";
import { useState } from "react";
import { useAuth } from "contexts/authContext";
import EditorParser from "editor/EditorParser";

import CourseTable from "pages/courses/table/CourseTable";
import EnrollFilterBar from "pages/courses/EnrollFilterBar";
import { useCourseListFilter } from "pages/courses/useCourseListFilter";
import ViewPopup from "pages/courses/view/ViewPopup";
import style from "style/pages/enrollment.module.scss";

export type TCoursesView =
  | "timeTable"
  | "enrollments"
  | "myDesgins"
  | "mentoring";

type Props = {
  user: any;
  view: TCoursesView;
  enrolledCourseList: any[];
  createdCourseList: any[];
  mentoringCourseList: any[];
};

const CoursesTab = (props: Props) => {
  const { user, view, enrolledCourseList, createdCourseList, mentoringCourseList } =
    props;

  return (
    <>
      <TimeTable selected={view} enrolledCourseList={enrolledCourseList} />
      <Enrollments selected={view} enrolledCourseList={enrolledCourseList} />
      <MyDesgins selected={view} createdCourseList={createdCourseList} />
      <Mentoring
        selected={view}
        mentoringCourseList={mentoringCourseList}
        user={user}
      />
    </>
  );
};

const TimeTable = (props: {
  selected: string;
  enrolledCourseList: Array<any>;
}) => {
  const { currentSeason } = useAuth();
  const [openCourseId, setOpenCourseId] = useState<string>();

  function syllabusToTime(s: any) {
    let result = {};
    if (s) {
      for (let i = 0; i < s.length; i++) {
        const element = s[i];
        for (let ii = 0; ii < element.time.length; ii++) {
          Object.assign(result, {
            [element.time[ii].label]:
              element.classTitle + "(" + element.classroom + ")",
          });
        }
      }
    }
    return result;
  }

  function syllabusIdByTime(s: any) {
    let result = {};
    if (s) {
      for (let i = 0; i < s.length; i++) {
        const element = s[i];
        for (let ii = 0; ii < element.time.length; ii++) {
          Object.assign(result, {
            [element.time[ii].label]: element._id,
          });
        }
      }
    }
    return result;
  }

  if (props.selected !== "timeTable") {
    return null;
  }

  return (
    <>
      <EditorParser
        type="timetable"
        auth="view"
        defaultTimetable={syllabusToTime(props.enrolledCourseList)}
        idTimetable={syllabusIdByTime(props.enrolledCourseList)}
        onClickCourse={setOpenCourseId}
        data={currentSeason?.formTimetable}
      />
      {openCourseId && (
        <ViewPopup
          course={openCourseId}
          setPopupActive={() => setOpenCourseId(undefined)}
        />
      )}
    </>
  );
};

const CourseListWithFilter = (props: {
  courseList: any[];
  storageKey: string;
  ariaLabel: string;
}) => {
  const { currentSeason } = useAuth();
  const subjectLabels = currentSeason?.subjects?.label ?? [];
  const {
    keyword,
    setKeyword,
    columnOptions,
    effectiveVisibleColumns,
    handleColumnToggle,
    handleShowAll,
    handleFilterReset,
    filterCourses,
  } = useCourseListFilter({
    storageKey: props.storageKey,
    subjectLabels,
  });

  const displayed = filterCourses(props.courseList);

  return (
    <>
      <EnrollFilterBar
        keyword={keyword}
        columns={columnOptions}
        visibleKeys={effectiveVisibleColumns}
        onToggleColumn={handleColumnToggle}
        onShowAll={handleShowAll}
        onReset={handleFilterReset}
        totalCount={props.courseList.length}
        ariaLabel={props.ariaLabel}
      />
      <CourseTable
        data={displayed}
        searchValue={keyword}
        onSearchChange={setKeyword}
        visibleKeys={effectiveVisibleColumns}
        subjectLabels={subjectLabels}
      />
    </>
  );
};

const Enrollments = (props: {
  selected: string;
  enrolledCourseList: any[];
}) => {
  const { currentSeason, currentRegistration } = useAuth();

  if (props.selected !== "enrollments") {
    return null;
  }

  const totalCourses = props.enrolledCourseList.length;
  const totalPoint = props.enrolledCourseList.reduce(
    (acc, cur) => acc + (cur.point || 0),
    0
  );
  const totalTimeSlots = props.enrolledCourseList.reduce(
    (acc, cur) => acc + (cur.time?.length || 0),
    0
  );

  const formEvaluation = currentSeason?.formEvaluation ?? [];

  const evaluationCounts: { label: string; count: number }[] = [];
  if (currentRegistration.role === "teacher") {
    for (const field of formEvaluation) {
      let count = 0;
      for (const item of props.enrolledCourseList) {
        if (item.evaluation?.[field.label]?.toString().trim()) {
          count++;
        }
      }
      evaluationCounts.push({ label: field.label, count });
    }
  }

  const summaryItems: { label: string; value: string }[] = [
    { label: i18n.t("pages:userSearchResult.sum.courses"), value: i18n.t(totalCourses === 1 ? "pages:userSearchResult.sum.coursesNOne" : "pages:userSearchResult.sum.coursesNMany", { n: totalCourses }) },
    { label: i18n.t("pages:userSearchResult.sum.credits"), value: i18n.t(totalPoint === 1 ? "pages:userSearchResult.sum.creditsNOne" : "pages:userSearchResult.sum.creditsNMany", { n: totalPoint }) },
    { label: i18n.t("pages:userSearchResult.sum.slots"), value: i18n.t(totalTimeSlots === 1 ? "pages:userSearchResult.sum.slotsNOne" : "pages:userSearchResult.sum.slotsNMany", { n: totalTimeSlots }) },
    ...evaluationCounts.map((ec) => ({
      label: ec.label,
      value: `${ec.count}/${totalCourses}`,
    })),
  ];

  return (
    <>
      <div
        className={`${style.summary_grid} ${style.summary_grid_fill}`}
        style={{ marginBottom: "12px" }}
      >
        {summaryItems.map((item, i) => (
          <div className={style.summary_item} key={i}>
            <span className={style.summary_label}>{item.label}</span>
            <span className={style.summary_value}>{item.value}</span>
          </div>
        ))}
      </div>
      <CourseListWithFilter
        courseList={props.enrolledCourseList}
        storageKey="userSearch.enrolled"
        ariaLabel={i18n.t("pages:userSearchResult.viewEnrolled")}
      />
    </>
  );
};

const MyDesgins = (props: { selected: string; createdCourseList: any[] }) => {
  if (props.selected !== "myDesgins") {
    return null;
  }

  return (
    <CourseListWithFilter
      courseList={props.createdCourseList}
      storageKey="userSearch.created"
      ariaLabel={i18n.t("pages:userSearchResult.viewCreated")}
    />
  );
};

const Mentoring = (props: {
  selected: string;
  mentoringCourseList: any[];
  user: any;
}) => {
  if (props.selected !== "mentoring") {
    return null;
  }

  return (
    <CourseListWithFilter
      courseList={props.mentoringCourseList}
      storageKey="userSearch.mentoring"
      ariaLabel={i18n.t("pages:userSearchResult.viewMentoring")}
    />
  );
};

export default CoursesTab;
