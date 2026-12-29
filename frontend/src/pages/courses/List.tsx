/**
 * @file Courses List Page
 * @page 수업 목록 페이지 (전체 목록)
 */

import i18n from "i18n";
import { useEffect, useState } from "react";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";

import style from "style/pages/enrollment.module.scss";

import Loading from "components/loading/Loading";

import CourseTable from "./table/CourseTable";
import EnrollFilterBar from "./EnrollFilterBar";
import { useCourseListFilter } from "./useCourseListFilter";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useRegisterAlterCourseList from "hooks/useRegisterAlterCourseList";
import { ALTER_LABEL_COURSE_LIST } from "./courseAlterText";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

type Props = {};

const Courses = (props: Props) => {
  const navigate = useAppNavigate();
  const { SyllabusAPI } = useAPIv2();

  const { currentSeason, currentRegistration } = useAuth();

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [courseList, setCourseList] = useState<any[]>([]);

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
    storageKey: "courses.list",
    subjectLabels,
  });

  async function getCreatedCourseList() {
    try {
      const { syllabuses } = await SyllabusAPI.RSyllabuses({
        query: {
          season: currentRegistration?.season,
        },
      });
      return syllabuses;
    } catch (err) {
      ALERT_ERROR(err);
    }
  }

  // Alter가 수업을 만들거나 지우거나 승인을 바꾸면 목록을 다시 읽는다(#2751).
  useEffect(() => onAlterRefresh("syllabus", () => setIsLoading(true)), []);

  useEffect(() => {
    if (isLoading) {
      if (!currentRegistration) {
        alert(i18n.t("courses:c.noSeason"));
        navigate("/");
      } else {
        getCreatedCourseList().then((res: any) => {
          setCourseList(res);
          setIsLoading(false);
        });
      }
    }
  }, [isLoading]);

  const displayedCourseList = filterCourses(courseList);

  const seasonLabel =
    currentRegistration?.year && currentRegistration?.term
      ? `${currentRegistration.year} ${currentRegistration.term}`
      : "";

  useRegisterAlterCourseList({
    enabled: !isLoading,
    label: ALTER_LABEL_COURSE_LIST,
    seasonLabel,
    getCourses: () => displayedCourseList,
  });

  return (
    <>
      <div className={style.section}>
        <div className={style.title}>{i18n.t("courses:list.title")}</div>
        {!isLoading ? (
          <>
            <EnrollFilterBar
              keyword={keyword}
              columns={columnOptions}
              visibleKeys={effectiveVisibleColumns}
              onToggleColumn={handleColumnToggle}
              onShowAll={handleShowAll}
              onReset={handleFilterReset}
              totalCount={courseList.length}
              ariaLabel={i18n.t("courses:filter.listAria")}
            />
            <CourseTable
              defaultPageBy={50}
              data={displayedCourseList}
              searchValue={keyword}
              onSearchChange={setKeyword}
              visibleKeys={effectiveVisibleColumns}
              subjectLabels={subjectLabels}
              preHeaderList={[
                {
                  text: "No",
                  type: "text",
                  key: "tableRowIndex",
                  width: "48px",
                  textAlign: "center",
                  whiteSpace: "pre",
                },
              ]}
            />
          </>
        ) : (
          <Loading height={"calc(100vh - 55px)"} />
        )}
      </div>
    </>
  );
};

export default Courses;
