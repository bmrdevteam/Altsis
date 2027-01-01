/**
 * @file User Page Tab Item - Basic
 *
 * @author jessie129j <jessie129j@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------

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

import { messageFromResponse } from "hooks/_message";
import i18n from "i18n";
import { useState, useEffect, useRef } from "react";
import style from "style/pages/admin/schools.module.scss";

// components
import Button from "components/button/Button";
import Input from "components/input/Input";
import Select from "components/select/Select";
import { AccountGrade, PARENT_GRADE, accountFromGrade } from "../parentAccount";
import Popup from "components/popup/Popup";
import useCloseGuard from "components/popup/useCloseGuard";

import _ from "lodash";
import Table from "components/tableV2/Table";
import Textarea from "components/textarea/Textarea";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { validate } from "functions/functions";

type Props = {
  setPopupAcitve: any;
  addUserList: (users: any[]) => void;
  setUser: React.Dispatch<any>;
  setEditPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
};

type TSchool = {
  _id: string;
  schoolId: string;
  schoolName: string;
};

type TUserSchool = {
  school: string;
  schoolId: string;
  schoolName: string;
  schoolAuth?: "manager" | "member";
};

type TInput = {
  auth: "admin" | "member" | "manager";
  isParent: boolean;
  userId: string;
  userName: string;
  password: string;
  email: string;
  tel: string;
  snsId: {
    google: string;
  };
};

function Add(props: Props) {
  const { UserAPI, SchoolAPI } = useAPIv2();

  const [isLoadingSchools, setIsLoadingSchools] = useState<boolean>(true);
  const [schoolList, setSchoolList] = useState<TSchool[]>([]);

  /* user fields */
  const selectedSchoolTextRef = useRef<string>("");

  const [schools, setSchools] = useState<TUserSchool[]>([]);
  const inputRef = useRef<TInput>({
    auth: "member",
    isParent: false,
    userId: "",
    userName: "",
    password: "",
    email: "",
    tel: "",
    snsId: {
      google: "",
    },
  });

  const { close } = useCloseGuard(props.setPopupAcitve, () => [schools, inputRef.current]);

  const addUserSchoolHandler = () => {
    if (selectedSchoolTextRef.current === "") return;

    const { _id, schoolId, schoolName } = JSON.parse(
      selectedSchoolTextRef.current
    );
    if (_.find(schools, (_school) => _school.school === _id)) return;

    setSchools([
      ...schools,
      {
        school: _id,
        schoolId,
        schoolName,
        schoolAuth:
          inputRef.current.auth === "manager" ? "manager" : "member",
      },
    ]);
  };

  const removeUserSchoolHandler = (sid: string) => {
    const idx = _.findIndex(schools, (_school) => _school.school === sid);
    if (idx !== -1) {
      schools.splice(idx, 1);
      setSchools([...schools]);
    }
  };

  async function addUserHandler() {
    const auth = inputRef.current.auth;
    const userId = inputRef.current.userId.trim();
    const userName = inputRef.current.userName.trim();
    const password = inputRef.current.password.trim();
    const tel =
      inputRef.current.tel.trim() !== ""
        ? inputRef.current.tel.trim()
        : undefined;
    const email =
      inputRef.current.email.trim() !== ""
        ? inputRef.current.email.trim()
        : undefined;
    const snsId = {
      google:
        inputRef.current.snsId.google.trim() !== ""
          ? inputRef.current.snsId.google.trim()
          : undefined,
    };

    /* validate */

    // validate userId
    if (userId === "") {
      return alert(i18n.t("admin:users.add.idRequired"));
    }
    if (!validate("userId", userId)) {
      return alert(i18n.t("admin:users.add.idInvalid"));
    }

    // validate userName
    if (userName === "") {
      return alert(i18n.t("admin:users.add.nameRequired"));
    }
    if (!validate("userName", userName)) {
      return alert(i18n.t("admin:users.add.nameInvalid"));
    }

    // validate password
    if (password === "") {
      return alert(i18n.t("admin:users.add.passwordRequired"));
    }
    if (!validate("password", password)) {
      return alert(i18n.t("admin:users.add.passwordInvalid"));
    }

    // validate email
    if (email && !validate("email", email)) {
      return alert(i18n.t("admin:users.add.emailInvalid"));
    }

    // validate tel
    if (tel && !validate("tel", tel)) {
      return alert(i18n.t("admin:users.add.telInvalid"));
    }

    // validate snsId
    if (snsId.google && !validate("email", snsId.google)) {
      return alert(i18n.t("admin:users.add.googleInvalid"));
    }

    try {
      const { user } = await UserAPI.CUser({
        data: {
          schools,
          auth,
          userId,
          userName,
          password,
          tel,
          email,
          snsId,
          ...(inputRef.current.isParent ? { isParent: true } : {}),
        },
      });

      alert(SUCCESS_MESSAGE);
      props.addUserList([user]);
      props.setUser(user);
      props.setPopupAcitve(false);
      props.setEditPopupActive(true);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  }

  useEffect(() => {
    if (isLoadingSchools) {
      SchoolAPI.RSchools()
        .then(({ schools }) => {
          setSchoolList(schools);
        })
        .then(() => setIsLoadingSchools(false))
        .catch((err: any) => alert(messageFromResponse(err)));
    }
  }, [isLoadingSchools]);

  return (
    <Popup
      setState={close}
      style={{ maxWidth: "480px", width: "100%" }}
      closeBtn
      title={i18n.t("admin:users.add.title")}
      contentScroll
    >
      <div className={style.popup}>
        <div style={{ display: "flex", alignItems: "end", gap: "12px" }}>
          <Select
            appearence="flat"
            label={i18n.t("admin:c.schools")}
            options={[
              { text: "", value: "" },
              ...schoolList.map((_school) => {
                return {
                  text: `${_school.schoolName}(${_school.schoolId})`,
                  value: JSON.stringify({
                    _id: _school._id,
                    schoolId: _school.schoolId,
                    schoolName: _school.schoolName,
                  }),
                };
              }),
            ]}
            onChange={(e: string) => {
              selectedSchoolTextRef.current = e;
            }}
          />
          <Button type="ghost" onClick={addUserSchoolHandler}>
            {i18n.t("admin:c.register")}
          </Button>
        </div>
        <div style={{ marginTop: "12px" }}>
          <Table
            type="object-array"
            data={schools.map((s) => ({
              ...s,
              isSchoolMgr: s.schoolAuth === "manager",
            }))}
            onChange={(rows: any[]) => {
              setSchools(
                rows.map((r) => ({
                  school: r.school,
                  schoolId: r.schoolId,
                  schoolName: r.schoolName,
                  schoolAuth: r.isSchoolMgr ? "manager" : "member",
                }))
              );
            }}
            header={[
              {
                text: "No",
                key: "tableRowIndex",
                type: "text",
                textAlign: "center",
                width: "20px",
              },
              {
                text: i18n.t("admin:c.schoolName"),
                key: "schoolName",
                fontSize: "12px",
                fontWeight: "600",
                textAlign: "center",
                width: "140px",
                type: "text",
              },
              {
                text: i18n.t("admin:c.schoolId"),
                key: "schoolId",
                fontSize: "12px",
                fontWeight: "600",
                textAlign: "center",
                width: "140px",
                type: "text",
              },
              {
                text: i18n.t("admin:c.schoolAdmin"),
                key: "isSchoolMgr",
                type: "toggle",
                textAlign: "center",
                width: "120px",
              },
              {
                text: i18n.t("admin:c.delete"),
                key: "delete",
                type: "button",
                onClick: (e: any) => {
                  removeUserSchoolHandler(e.school);
                },
                width: "80px",
                textAlign: "center",
                btnStyle: {
                  border: true,
                  color: "red",
                  padding: "4px",
                  round: true,
                },
              },
            ]}
          />
        </div>

        <div
          style={{
            display: "flex",
            gap: "24px",
            marginTop: "24px",
            flexDirection: "column",
          }}
        >
          <Select
            style={{ minHeight: "30px" }}
            label={i18n.t("admin:c.grade")}
            required
            options={[
              { text: i18n.t("admin:c.member"), value: "member" },
              { text: i18n.t("admin:c.parent"), value: PARENT_GRADE },
              { text: i18n.t("admin:c.manager"), value: "manager" },
              { text: i18n.t("admin:c.admin"), value: "admin" },
            ]}
            setValue={(e: AccountGrade) => {
              const account = accountFromGrade(e);
              inputRef.current.auth = account.auth;
              inputRef.current.isParent = account.isParent;
            }}
            appearence={"flat"}
          />
          <Input
            key="userId"
            appearence="flat"
            label="ID"
            required={true}
            onChange={(e: any) => {
              inputRef.current.userId = e.target.value;
            }}
            placeholder={i18n.t("admin:users.add.idHint")}
          />
          <Input
            appearence="flat"
            label={i18n.t("admin:c.name")}
            required={true}
            onChange={(e: any) => {
              inputRef.current.userName = e.target.value;
            }}
            placeholder={i18n.t("admin:users.add.nameHint")}
          />
          <Input
            appearence="flat"
            label={i18n.t("admin:c.password")}
            required={true}
            onChange={(e: any) => {
              inputRef.current.password = e.target.value;
            }}
            placeholder={i18n.t("admin:users.add.passwordHint")}
          />
          <Input
            appearence="flat"
            label={i18n.t("admin:c.email")}
            onChange={(e: any) => {
              inputRef.current.email = e.target.value;
            }}
          />
          <Input
            appearence="flat"
            label={i18n.t("admin:c.googleEmail")}
            onChange={(e: any) => {
              inputRef.current.snsId.google = e.target.value;
            }}
          />
          <Input
            appearence="flat"
            label={i18n.t("admin:c.tel")}
            onChange={(e: any) => {
              inputRef.current.tel = e.target.value;
            }}
          />
        </div>

        <Button
          type={"ghost"}
          onClick={addUserHandler}
          style={{
            borderRadius: "4px",
            height: "32px",
            boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
            marginTop: "24px",
          }}
        >
          {i18n.t("admin:c.create")}
        </Button>
      </div>
    </Popup>
  );
}

export default Add;
