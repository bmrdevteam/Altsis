/**
 * @file Mentoring teacher popup
 * @page 수업 개설/수정 뷰 - 강의계획서 멘토 수정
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
import { useEffect, useRef } from "react";
import { useAuth } from "contexts/authContext";

import style from "style/pages/courses/course.module.scss";

// components
import Popup from "components/popup/Popup";
import Table from "components/tableV2/Table";

import _ from "lodash";
import Button from "components/button/Button";
import { selectableUsers } from "components/userActivation/userActivation";
import { buildSelectedTeachers, TeacherIdentity } from "./mentorSelection";

type Props = {
  setPopupActive: any;
  /** 수업에 이미 있는 교사. 승인(confirmed) 등 팝업이 다루지 않는 값도 함께 온다. */
  selectedTeachers?: TeacherIdentity[];
  setCourseMentorList: (teachers: TeacherIdentity[]) => void;
};

const Index = (props: Props) => {
  const { currentSeason } = useAuth();

  const teacherListRef = useRef<
    {
      _id: string;
      userId: string;
      userName: string;
      tableRowChecked: boolean;
    }[]
  >([]);

  const getDefaultTeacherList = () => {
    // 비활성(졸업·퇴직) 교사는 숨기되, 이미 선택된 교사는 남겨 저장 때 빠지지 않게 한다.
    const teachers = selectableUsers(
      (currentSeason?.registrations ?? []).filter(
        (reg) => reg.role === "teacher"
      ),
      (reg) => reg.user,
      (props.selectedTeachers ?? []).map((teacher) => teacher._id)
    );
    return (
      teachers
        .map((reg) => {
          return {
            _id: reg.user,
            userId: reg.userId,
            userName: reg.userName,
            tableRowChecked: props.selectedTeachers
              ? _.find(props.selectedTeachers, {
                  _id: reg.user,
                })
                ? true
                : false
              : false,
          };
        }) ?? []
    );
  };

  useEffect(() => {
    if (currentSeason) {
      teacherListRef.current = getDefaultTeacherList();
    }

    return () => {};
  }, [currentSeason]);

  return (
    <Popup
      setState={props.setPopupActive}
      title={i18n.t("courses:mentorPopup.title")}
      closeBtn
      contentScroll
      style={{ width: "900px" }}
      footer={
        <Button
          type="ghost"
          onClick={() => {
            // 남아 있는 교사는 원래 항목(승인 상태 포함)을 그대로 쓴다.
            props.setCourseMentorList(
              buildSelectedTeachers(
                props.selectedTeachers,
                _.filter(teacherListRef.current, {
                  tableRowChecked: true,
                })
              )
            );
            props.setPopupActive(false);
          }}
        >
          {i18n.t("courses:c.select")}
        </Button>
      }
    >
      <div className={style.section}>
        <Table
          data={getDefaultTeacherList()}
          type="object-array"
          control
          onChange={(value: any[]) => {
            teacherListRef.current = value;
          }}
          header={[
            {
              text: "checkbox",
              key: "",
              type: "checkbox",
              width: "48px",
            },
            {
              text: i18n.t("courses:bulk.teacherName"),
              key: "userName",
              type: "text",
              textAlign: "center",
            },
            {
              text: i18n.t("courses:bulk.teacherId"),
              key: "userId",
              type: "text",
              textAlign: "center",
            },
          ]}
        />
      </div>
    </Popup>
  );
};

export default Index;
