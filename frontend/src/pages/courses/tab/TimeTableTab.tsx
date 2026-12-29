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
import Svg from "assets/svg/Svg";

type Props = { courseList: any[] };

const Timetable = (props: Props) => {
  const navigate = useAppNavigate();

  const { currentSeason, currentRegistration } = useAuth();

  useEffect(() => {
    if (!currentRegistration) {
      alert(i18n.t("courses:c.noSeason"));
      navigate("/");
    }
    return () => {};
  }, [currentRegistration]);

  function syllabusLabelByTime(s: any) {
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

  return (
    <div className={style.tab_panel}>
      {currentSeason?.formTimetable && (
        <>
          <div
            className={style.print_actions}
            style={{ display: "flex", justifyContent: "flex-end" }}
          >
            <div
              className="btn"
              onClick={() => {
                window.print();
              }}
              title={i18n.t("courses:c.print")}
            >
              <Svg type={"print"} />
            </div>
          </div>
          <EditorParser
            type={"timetable"}
            auth="view"
            defaultTimetable={syllabusLabelByTime(props.courseList)}
            idTimetable={syllabusIdByTime(props.courseList)}
            onClickCourse={(id: string) => {
              navigate("/courses/enrolled/" + id);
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
