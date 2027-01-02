/**
 * @file Created Course List Page
 * @page 수업 - 개설 수업(탭)
 */

import i18n from "i18n";
import { useAppNavigate } from "hooks/useAppNavigate";
import style from "style/pages/enrollment.module.scss";

import CourseTable from "pages/courses/table/CourseTable";
import EnrollFilterBar from "pages/courses/EnrollFilterBar";
import { useCourseListFilter } from "pages/courses/useCourseListFilter";
import { useAuth } from "contexts/authContext";
import Divider from "components/divider/Divider";
import { computeCreatedSummary, withItemIds } from "utils/computeCourseSummaries";
import { goalItemLabel, goalItemValue } from "pages/goals/goalItemLabel";
import { TEvalChipLabel } from "pages/courses/courseTodosCache";
import CourseListAction from "pages/courses/CourseListAction";
type Props = {
  courseList: any[];
  evaluationBySyllabusId?: Record<string, TEvalChipLabel>;
};

const CoursesMyList = (props: Props) => {
  const { currentSeason } = useAuth();
  const navigate = useAppNavigate();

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
    storageKey: "courses.created",
    subjectLabels,
  });

  const summaryItems = withItemIds("created", computeCreatedSummary(props.courseList));
  const displayedCourseList = filterCourses(props.courseList);

  return (
    <>
      <div className={style.tab_panel}>
        <div className={style.summary_grid}>
          {summaryItems.map((item, i) => (
            <div className={style.summary_item} key={i}>
              <span className={style.summary_label}>{goalItemLabel(item.id as string, item.label)}</span>
              <span className={style.summary_value}>{goalItemValue(item.value)}</span>
            </div>
          ))}
          <CourseListAction to="design" />
        </div>
        <Divider />
        <EnrollFilterBar
          keyword={keyword}
          columns={columnOptions}
          visibleKeys={effectiveVisibleColumns}
          onToggleColumn={handleColumnToggle}
          onShowAll={handleShowAll}
          onReset={handleFilterReset}
          totalCount={props.courseList.length}
          ariaLabel={i18n.t("courses:filter.createdAria")}
        />
        <CourseTable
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
          showStatus={true}
          evaluationBySyllabusId={props.evaluationBySyllabusId}
          onClickDetail={(e: any) => {
            navigate(`/courses/created/${e._id}`);
          }}
        />
      </div>
    </>
  );
};

export default CoursesMyList;
