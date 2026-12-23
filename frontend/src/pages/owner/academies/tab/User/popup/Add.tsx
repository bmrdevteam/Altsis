/**
 * @file Owner User Add Popup
 *
 * @author devgoodway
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

import { messageFromResponse } from "hooks/_message";
import i18n from "i18n";
import { useState, useEffect, useRef } from "react";

import style from "style/pages/admin/schools.module.scss";

// components
import Button from "components/button/Button";
import Input from "components/input/Input";
import Select from "components/select/Select";
import Popup from "components/popup/Popup";
import _ from "lodash";
import Table from "components/tableV2/Table";

import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { validate } from "functions/functions";

type Props = {
  academyId: string;
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  addUserList: (users: any[]) => void;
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
    userId: "",
    userName: "",
    password: "",
    email: "",
    tel: "",
    snsId: {
      google: "",
    },
  });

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
      return alert(i18n.t("owner:user.add.idRequired"));
    }
    if (!validate("userId", userId)) {
      return alert(i18n.t("owner:user.add.idInvalid"));
    }

    // validate userName
    if (userName === "") {
      return alert(i18n.t("owner:user.add.nameRequired"));
    }
    if (!validate("userName", userName)) {
      return alert(i18n.t("owner:user.add.nameInvalid"));
    }

    // validate password
    if (password === "") {
      return alert(i18n.t("owner:user.add.passwordRequired"));
    }
    if (!validate("password", password)) {
      return alert(i18n.t("owner:user.add.passwordInvalid"));
    }

    // validate email
    if (email && !validate("email", email)) {
      return alert(i18n.t("owner:user.add.emailInvalid"));
    }

    // validate tel
    if (tel && !validate("tel", tel)) {
      return alert(i18n.t("owner:user.add.telInvalid"));
    }

    // validate snsId
    if (snsId.google && !validate("email", snsId.google)) {
      return alert(i18n.t("owner:user.add.snsInvalid"));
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
          academyId: props.academyId,
        },
      });

      alert(SUCCESS_MESSAGE);
      props.addUserList([user]);
      props.setPopupActive(false);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  }

  useEffect(() => {
    if (isLoadingSchools) {
      SchoolAPI.RSchools({ query: { academyId: props.academyId } })
        .then(({ schools }) => {
          setSchoolList(schools);
        })
        .then(() => setIsLoadingSchools(false))
        .catch((err: any) => alert(messageFromResponse(err, "Failed to load schools")));
    }
  }, [isLoadingSchools]);

  return (
    <Popup
      setState={props.setPopupActive}
      style={{ maxWidth: "480px", width: "100%" }}
      closeBtn
      title={i18n.t("owner:user.add.title")}
      contentScroll
    >
      <div className={style.popup}>
        <div style={{ display: "flex", alignItems: "end", gap: "12px" }}>
          <Select
            appearence="flat"
            label={i18n.t("owner:user.schools")}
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
            {i18n.t("owner:user.addSchool")}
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
                text: i18n.t("owner:col.schoolName"),
                key: "schoolName",
                fontSize: "12px",
                fontWeight: "600",
                textAlign: "center",
                width: "140px",
                type: "text",
              },
              {
                text: i18n.t("owner:col.schoolId"),
                key: "schoolId",
                fontSize: "12px",
                fontWeight: "600",
                textAlign: "center",
                width: "140px",
                type: "text",
              },
              {
                text: i18n.t("owner:user.add.schoolAdmin"),
                key: "isSchoolMgr",
                type: "toggle",
                textAlign: "center",
                width: "120px",
              },
              {
                text: i18n.t("owner:action.delete"),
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
            label={i18n.t("owner:col.auth")}
            required
            options={[
              { text: i18n.t("owner:auth.member"), value: "member" },
              { text: i18n.t("owner:auth.manager"), value: "manager" },
              { text: i18n.t("owner:auth.admin"), value: "admin" },
            ]}
            setValue={(e: "admin" | "member" | "manager") => (inputRef.current.auth = e)}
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
            placeholder={i18n.t("owner:user.add.idHint")}
          />
          <Input
            appearence="flat"
            label={i18n.t("owner:col.name")}
            required={true}
            onChange={(e: any) => {
              inputRef.current.userName = e.target.value;
            }}
            placeholder={i18n.t("owner:user.add.nameHint")}
          />
          <Input
            appearence="flat"
            label={i18n.t("owner:user.add.password")}
            required={true}
            onChange={(e: any) => {
              inputRef.current.password = e.target.value;
            }}
            placeholder={i18n.t("owner:user.add.passwordHint")}
          />
          <Input
            appearence="flat"
            label={i18n.t("owner:col.email")}
            onChange={(e: any) => {
              inputRef.current.email = e.target.value;
            }}
          />
          <Input
            appearence="flat"
            label={i18n.t("owner:user.add.googleEmail")}
            onChange={(e: any) => {
              inputRef.current.snsId.google = e.target.value;
            }}
          />
          <Input
            appearence="flat"
            label={i18n.t("owner:col.tel")}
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
          {i18n.t("owner:action.create")}
        </Button>
      </div>
    </Popup>
  );
}

export default Add;
