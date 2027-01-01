/**
 * @file Mentoring teacher popup
 * @page 수업 개설/수정 뷰 - 강의계획서 시간&강의실 수정 팝업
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
import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "contexts/authContext";

// components
import Popup from "components/popup/Popup";
import { PanelButton } from "components/panel/Panel";
import Select from "components/select/Select";
import EditorParser from "editor/EditorParser";
import _ from "lodash";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import CourseView from "../ViewPopup";

type Props = {
  syllabus?: string;
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  classroom: string;
  strictMode?: boolean;
  setClassroom: React.Dispatch<React.SetStateAction<string>>;
  time: {
    label: string;
    day: string;
    start: string;
    end: string;
  }[];
  setTime: React.Dispatch<
    React.SetStateAction<
      {
        label: string;
        day: string;
        start: string;
        end: string;
      }[]
    >
  >;
};

/** 고른 칸의 시간 이름. 처음 받은 칸은 키가 이름이고, 표에서 새로 고른 칸은 키가 칸 id라 값의 label을 쓴다. */
const timeLabel = (picked: { [key: string]: any }, key: string): string => picked[key]?.label || key;

const Index = (props: Props) => {
  const { currentSeason } = useAuth();
  const { SyllabusAPI } = useAPIv2();

  const [classroom, setClassroom] = useState<string>(props.classroom);
  const timeRef = useRef<{ [key: string]: any }>({});
  const [timetableKey, setTimetableKey] = useState(0); // 시간을 풀면 표를 다시 그려 푼 칸이 남지 않게

  const [syllabusList, setSyllabusList] = useState<any[]>([]);

  const [coursePopupActive, setCoursePoupActive] = useState<boolean>(false);
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [availableClassrooms, setAvailableClassrooms] = useState<any[]>([]);

  // 강의실을 쓰는 다른 수업들. 지금 고치는 수업은 늘 뺀다: 목록·겹침 두 곳이 같은 기준을 쓴다(#2596: 자기 강의실이 「이미 쓰는 곳」이 됐다).
  const othersIn = async (room: string) => {
    const { syllabuses } = await SyllabusAPI.RSyllabuses({ query: { season: currentSeason?._id, classroom: room } });
    return (syllabuses || []).filter((s: any) => !props.syllabus || String(s._id) !== String(props.syllabus));
  };

  const updateSyllabusList = async () => {
    if (classroom === "") return setSyllabusList([]);
    try {
      const syllabuses = await othersIn(classroom);
      // 강의실을 바꾸면 새 강의실에서 이미 쓰는 시간만 풀고 알린다(#2558). 예전에는 고른 시간을 모두 비웠다.
      const taken = new Set(syllabuses.flatMap((s: any) => (s.time || []).map((t: any) => t.label)));
      // 고른 칸의 키는 시간 이름이 아니라 칸 id일 수 있어 값의 label로 견준다(#2558 재확인).
      const releasedKeys = Object.keys(timeRef.current).filter((key) => taken.has(timeLabel(timeRef.current, key)));
      const released = releasedKeys.map((key) => timeLabel(timeRef.current, key));
      releasedKeys.forEach((key) => delete timeRef.current[key]);
      if (released.length) { setTimetableKey((k) => k + 1); alert(i18n.t("courses:room.released", { classroom, times: released.join(", ") })); }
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


  function getAvailableClassrooms() {
    Promise.all(
      (currentSeason?.classrooms || []).map(async (value) => {
        const syllabuses = await othersIn(value);
        const used = syllabusLabelByTime(syllabuses);
        const isAvailable = !Object.keys(timeRef.current).some((key) => timeLabel(timeRef.current, key) in used);
    
        return isAvailable ? value : null; // 조건에 맞으면 value를 반환, 아니면 null
      })
    ).then((results) => {
      // 상태를 불변성을 유지하며 업데이트
      setAvailableClassrooms(results.filter(Boolean));
    });
    setAvailableClassrooms(availableClassrooms);
  }

  useEffect(() => {
    updateSyllabusList();
    return () => {};
  }, [classroom]);

  useEffect(() => {
    timeRef.current = _.keyBy(props.time, "label");
    return () => {};
  }, [props.time]);

  useEffect(() => {
    getAvailableClassrooms();
  }, [currentSeason, props.time]);

  return (
    <>
      <Popup
        contentScroll
        setState={props.setPopupActive}
        title={i18n.t("courses:draft.pickRoomTime")}
        closeBtn
        style={{ width: "900px" }}
        headActions={
          <PanelButton
            kind="primary"
            onClick={() => {
              props.setClassroom(classroom);
              props.setTime(Object.values(timeRef.current));
              props.setPopupActive(false);
            }}
          >
            {i18n.t("courses:c.select")}
          </PanelButton>
        }
      >          
      {props.strictMode ? (
        <Select
          appearence="flat"
          options={[
            { value: "", text: "" },
            ...availableClassrooms.map((val: any) => {
              return { value: val, text: val };
            }),
          ]}
          onChange={(e: any) => {
            setClassroom(e);
          }}
          selectedValue={classroom} // 목록이 늦게 와도 지금 강의실이 골라져 있게(#2596)
          label={i18n.t("courses:room.pick")}
        />
      ) : (
        <Select
          appearence="flat"
          options={[
            { value: "", text: "" },
            ...(currentSeason?.classrooms || []).map((val: any) => {
              return { value: val, text: val };
            }),
          ]}
          onChange={(e: any) => setClassroom(e)}
          defaultSelectedValue={props.classroom}
          label={i18n.t("courses:room.pick")}
        />
      )}
        <div style={{ height: "24px" }}></div>
        <EditorParser
          key={timetableKey}
          type="timetable"
          auth="edit"
          onChange={(data) => {
            timeRef.current = data;
          }}
          defaultTimetable={syllabusLabelByTime(syllabusList)}
          idTimetable={syllabusIdByTime(syllabusList)}
          onClickCourse={(id: string) => {
            setSelectedCourseId(id);
            setCoursePoupActive(true);
          }}
          defaultValues={timeRef.current}
          data={currentSeason?.formTimetable}
          strictMode={props.strictMode}
        />
      </Popup>
      {coursePopupActive && selectedCourseId !== "" && (
        <CourseView
          setPopupActive={setCoursePoupActive}
          course={selectedCourseId}
        />
      )}
    </>
  );
};

export default Index;
