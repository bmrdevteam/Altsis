import i18n from "i18n";
/**
 * @file Classroom view
 * @page 강의실 현황
 *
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
import { useEffect, useState } from "react";
import { useAuth } from "contexts/authContext";
import { useAppNavigate } from "hooks/useAppNavigate";

// components
import Select from "components/select/Select";
import EditorParser from "editor/EditorParser";

import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { seasonStatus } from "utils/seasonStatus";

import style from "style/pages/admin/schools.module.scss";

type Props = {};

const Index = (props: Props) => {
  const { currentSeason, currentRegistration } = useAuth();
  const seasonState = seasonStatus(currentRegistration, currentSeason);
  const { SyllabusAPI } = useAPIv2();
  const navigate = useAppNavigate();

  const [syllabusList, setSyllabusList] = useState<any[]>([]);

  // 볼 학기가 없으면 다른 수업 화면(수업·전체 목록)과 같이 첫 화면으로 보낸다
  useEffect(() => {
    if (seasonState !== "none") return;
    alert(i18n.t("courses:c.noSeason"));
    navigate("/", { replace: true });
  }, [seasonState]);

  const updateSyllabusList = async (classroom: string) => {
    if (!classroom || classroom === "") return setSyllabusList([]);
    try {
      const { syllabuses } = await SyllabusAPI.RSyllabuses({
        query: {
          season: currentSeason?._id,
          classroom,
        },
      });
      setSyllabusList(syllabuses);
    } catch (err) {
      ALERT_ERROR(err);
      setSyllabusList([]);
    }
  };

  function syllabusLabelByTime(s: any) {
    let result = {};
    if (s) {
      for (let i = 0; i < s.length; i++) {
        const element = s[i];
        for (let ii = 0; ii < element.time.length; ii++) {
          Object.assign(result, {
            [element.time[ii].label]: element.classTitle,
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

  // 새로고침·직접 주소로 열면 학기 정보를 읽기 전에 그려 흰 화면이 됐다(#813). 학기를 읽은 뒤 그린다.
  if (seasonState === "none") return null;
  if (seasonState === "loading") {
    return (
      <div className={style.section}>
        <div className={style.title}>{i18n.t("pages:classrooms.title")}</div>
        <div style={{ height: "12px" }}></div>
        <div>{i18n.t("pages:classrooms.loadingSeason")}</div>
      </div>
    );
  }

  return (
    <>
      <div className={style.section}>
        <div className={style.title}>{i18n.t("pages:classrooms.title")}</div>
        <div style={{ height: "12px" }}></div>
        <Select
          appearence="flat"
          options={[
            { value: "", text: i18n.t("pages:classrooms.pick") },
            ...(currentSeason?.classrooms || []).map((val: any) => {
              return { value: val, text: val };
            }),
          ]}
          onChange={(classroom: string) => {
            updateSyllabusList(classroom);
          }}
          defaultSelectedValue={""}
          label={i18n.t("pages:classrooms.room")}
          required
        />
        <div style={{ height: "24px" }}></div>
        <EditorParser
          type="timetable"
          auth="view"
          defaultTimetable={syllabusLabelByTime( syllabusList)}
          idTimetable={syllabusIdByTime(syllabusList)}
          onClickCourse={(id: string) => {
            navigate(`/courses/mentoring/${id}`);
          }}
          data={currentSeason?.formTimetable}
        />
      </div>
    </>
  );
};

export default Index;
