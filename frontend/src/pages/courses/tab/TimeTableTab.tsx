/**
 * @file Timetable Page
 * @page 수업 - 시간표(탭)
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
import { useEffect } from "react";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";

import style from "style/pages/enrollment.module.scss";

import EditorParser from "editor/EditorParser";
import IconButton from "components/button/IconButton";
import { courseIdByTime, courseLabelByTime } from "../courseTimetable";

/** courseList의 _id는 「enrolled/…」·「mentoring/…」(courseTimetable.ts의 timetableCourses) */
type Props = { courseList: any[] };

const Timetable = (props: Props) => {
  const navigate = useAppNavigate();

  const { currentSeason, currentRegistration } = useAuth();

  useEffect(() => {
    if (!currentRegistration) {
      alert(i18n.t("courses:c.noSeason"));
      navigate("/", { replace: true });
    }
    return () => {};
  }, [currentRegistration]);

  return (
    <div className={style.tab_panel}>
      {currentSeason?.formTimetable && (
        <>
          <div
            className={style.print_actions}
            style={{ display: "flex", justifyContent: "flex-end" }}
          >
            <IconButton icon="print" label={i18n.t("courses:c.print")} onClick={() => window.print()} />
          </div>
          <EditorParser
            type={"timetable"}
            auth="view"
            defaultTimetable={courseLabelByTime(props.courseList)}
            idTimetable={courseIdByTime(props.courseList)}
            onClickCourse={(id: string) => {
              navigate("/courses/" + id);
            }}
            data={currentSeason?.formTimetable}
          />
          <div style={{ height: "24px" }}></div>
        </>
      )}
    </div>
  );
};

export default Timetable;
