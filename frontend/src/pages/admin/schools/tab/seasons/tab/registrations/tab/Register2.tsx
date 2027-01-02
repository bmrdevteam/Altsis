/**
 * @file Seasons Page Tab Item - Registration - Register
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
import { TRegistrationRole } from "types/registrations";
import { useState, useRef, useEffect } from "react";
import { isSelectableUser } from "components/userActivation/userActivation";
import _ from "lodash";

import style from "style/pages/admin/schools.module.scss";

// components
import Button from "components/button/Button";
import Table from "components/tableV2/Table";
import Popup from "components/popup/Popup";
import Select from "components/select/Select";
import Input from "components/input/Input";
import Autofill from "components/input/Autofill";

import useAPIv2 from "hooks/useAPIv2";
import { TSeasonWithRegistrations } from "types/seasons";
import Progress from "components/progress/Progress";
import Callout from "components/callout/Callout";
import { messageFromError } from "hooks/_message";

type Props = {
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  seasonData: TSeasonWithRegistrations;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
};

type TRegistrationInfo = {
  role: TRegistrationRole;
  grade?: string;
  group?: string;
  teacher?: string;
  teacherId?: string;
  teacherName?: string;
  subTeacher?: string;
  subTeacherId?: string;
  subTeacherName?: string;
};

type TUser = {
  _id: string;
  userId: string;
  userName: string;
};

function Basic(props: Props) {
  const { UserAPI, RegistrationAPI } = useAPIv2();

  const [userList, setUserList] = useState<TUser[]>();
  const selectedUsers = useRef<TUser[]>([]);

  const [resultPopupActive, setResultPopupActive] = useState<boolean>(false);
  const [ratio, setRatio] = useState<number>(0);
  const [failedUserList, setFailedUserList] = useState<
    (TUser & { message: string })[]
  >([]);

  //role, grade, group, teacher, subTeacher
  const infoRef = useRef<TRegistrationInfo>({
    role: "student",
    grade: "",
    group: "",
  });

  const teachers = [
    {
      text: ``,
      value: JSON.stringify({
        teacher: "",
        teacherId: "",
        teacherName: "",
      }),
    },
    ..._.filter(props.seasonData.registrations, {
      role: "teacher",
    }).map((registration: any) => {
      return {
        text: `${registration.userName}(${registration.userId})`,
        value: JSON.stringify({
          teacher: registration.user,
          teacherId: registration.userId,
          teacherName: registration.userName,
        }),
      };
    }),
  ];

  const registerHandler = async () => {
    // 아무도 고르지 않으면 막대가 차지 않아 닫을 수 없는 창에 갇힌다
    if (selectedUsers.current.length === 0) return alert(i18n.t("admin:users.noneSelected"));
    setResultPopupActive(true);

    const failedUserList: (TUser & { message: string })[] = [];

    for (let i = 0; i < selectedUsers.current.length; i++) {
      try {
        await RegistrationAPI.CRegistration({
          data: {
            season: props.seasonData._id,
            user: selectedUsers.current[i]._id,
            role: infoRef.current.role,
            grade: infoRef.current.grade,
            group: infoRef.current.group,
            teacher: infoRef.current.teacher,
            subTeacher: infoRef.current.subTeacher,
          },
        });
      } catch (err: any) {
        failedUserList.push({
          ...selectedUsers.current[i],
          message: messageFromError(err),
        });
      } finally {
        setRatio((i + 1) / selectedUsers.current.length);
      }
    }
    if (failedUserList.length === 0) alert(SUCCESS_MESSAGE);
    setFailedUserList(failedUserList);

    props.setIsLoading(true);
  };

  useEffect(() => {
    UserAPI.RUsers({ query: { sid: props.seasonData.school } }).then(
      ({ users }) => {
        // 비활성(졸업·퇴직) 계정은 학기에 등록할 수 없으므로 후보에서 뺀다.
        setUserList(
          _.differenceBy(
            users.filter(isSelectableUser),
            props.seasonData.registrations,
            "userId"
          )
        );
      }
    );
  }, []);

  return (
    <>
      <Popup
        title={i18n.t("admin:seasons.reg.register")}
        setState={props.setPopupActive}
        style={{ maxWidth: "800px" }}
        closeBtn
        contentScroll
        footer={
          <Button type={"ghost"} onClick={registerHandler}>
            {i18n.t("admin:seasons.reg.addToSeason")}
          </Button>
        }
      >
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            gap: "24px",
            alignItems: "flex-start",
            height: "480px",
          }}
        >
          <div
            className={style.popup}
            style={{ overflowY: "scroll", height: "100%" }}
          >
            <div className={style.row}>
              <Table
                type="object-array"
                defaultPageBy={50}
                onChange={(value: any[]) => {
                  selectedUsers.current = _.filter(value, {
                    tableRowChecked: true,
                  }).map((val: any) => {
                    return {
                      _id: val._id,
                      userId: val.userId,
                      userName: val.userName,
                    };
                  });
                }}
                control
                data={userList}
                header={[
                  {
                    text: "",
                    key: "checkbox",
                    type: "checkbox",
                    width: "48px",
                    textAlign: "center",
                  },
                  {
                    text: i18n.t("admin:c.name"),
                    key: "userName",
                    type: "text",
                    textAlign: "center",
                  },
                  {
                    text: "ID",
                    key: "userId",
                    type: "text",
                    textAlign: "center",
                  },
                ]}
              />
            </div>
          </div>
          <div
            id="scrollDiv"
            className={style.popup}
            style={{ overflowY: "scroll", height: "100%" }}
          >
            <div className={style.row}>
              <Select
                options={[
                  { text: i18n.t("admin:goals.student"), value: "student" },
                  { text: i18n.t("admin:ai.teacher"), value: "teacher" },
                  { text: i18n.t("admin:c.parent"), value: "parent" },
                ]}
                appearence="flat"
                label={i18n.t("admin:ai.role")}
                required
                onChange={(e: any) => {
                  infoRef.current.role = e;
                }}
              />
            </div>

            <div className={style.row} style={{ marginTop: "24px" }}>
              <Input
                appearence="flat"
                label={i18n.t("admin:seasons.reg.grade")}
                onChange={(e: any) => {
                  infoRef.current.grade = e.target.value;
                }}
              />
            </div>

            <div className={style.row} style={{ marginTop: "24px" }}>
              <Input
                appearence="flat"
                label={i18n.t("admin:seasons.reg.group")}
                onChange={(e: any) => {
                  infoRef.current.group = e.target.value;
                }}
              />
            </div>

            <div className={style.row} style={{ marginTop: "24px" }}>
              <Autofill
                onEdit={(edit: boolean) => {
                  const scrollDiv = document.getElementById("scrollDiv");
                  scrollDiv?.scrollTo(0, scrollDiv.scrollHeight);
                }}
                options={teachers}
                appearence="flat"
                label={i18n.t("admin:seasons.reg.teacherLong")}
                onChange={(e: any) => {
                  const {
                    teacher: _teacher,
                    teacherId: _teacherId,
                    teacherName: _teacherName,
                  } = JSON.parse(e);
                  infoRef.current.teacher = _teacher;
                  infoRef.current.teacherId = _teacherId;
                  infoRef.current.teacherName = _teacherName;
                }}
              />
            </div>
            <div className={style.row} style={{ marginTop: "24px" }}>
              <Autofill
                onEdit={(edit: boolean) => {
                  const scrollDiv = document.getElementById("scrollDiv");
                  scrollDiv?.scrollTo(0, scrollDiv.scrollHeight);
                }}
                options={teachers}
                appearence="flat"
                label={i18n.t("admin:seasons.reg.subTeacherLong")}
                onChange={(e: any) => {
                  const {
                    teacher: _teacher,
                    teacherId: _teacherId,
                    teacherName: _teacherName,
                  } = JSON.parse(e);
                  infoRef.current.subTeacher = _teacher;
                  infoRef.current.subTeacherId = _teacherId;
                  infoRef.current.subTeacherName = _teacherName;
                }}
              />
            </div>
          </div>
        </div>
      </Popup>
      {resultPopupActive && (
        <Popup
          setState={() => {}}
          style={{ maxWidth: "640px", width: "100%" }}
          title={i18n.t("admin:seasons.reg.bulkRegister")}
          contentScroll
        >
          <div className={style.popup}>
            <Progress value={ratio} style={{ margin: "12px 0px" }} />
            {failedUserList.length > 0 && (
              <Callout
                type="error"
                showIcon
                title={i18n.t(failedUserList.length === 1 ? "admin:seasons.reg.unsavedNOne" : "admin:seasons.reg.unsavedNMany", { n: failedUserList.length })}
                items={failedUserList.map((user) => ({
                  key: user._id,
                  label: user.userId,
                  message: user.message,
                }))}
              />
            )}
            {ratio === 1 && (
              <div>
                <Button
                  type={"ghost"}
                  onClick={() => props.setPopupActive(false)}
                  style={{
                    borderRadius: "4px",
                    height: "32px",
                    boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                    marginTop: "24px",
                  }}
                >
                  {i18n.t("admin:c.ok")}
                </Button>
              </div>
            )}
          </div>
        </Popup>
      )}
    </>
  );
}

export default Basic;
