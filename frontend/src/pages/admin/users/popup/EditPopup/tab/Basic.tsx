/**
 * @file User Edit Popup Tab Item - Basic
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
import { useState, useRef, useEffect } from "react";

import style from "style/pages/admin/schools.module.scss";

// components
import Button from "components/button/Button";
import Input from "components/input/Input";
import Select from "components/select/Select";

import useAPIV2, { ALERT_ERROR } from "hooks/useAPIv2";
import { validate } from "functions/functions";

const AUTH_KEY = { member: "admin:c.member", manager: "admin:c.manager", admin: "admin:c.admin" } as const;

type Props = {
  user: any;
  setUser: React.Dispatch<any>;
};

function Basic(props: Props) {
  const { UserAPI } = useAPIV2();
  const [refresh, setRefresh] = useState<boolean>(false);
  const [authPickKey, setAuthPickKey] = useState(0);
  const userNameRef = useRef<string>(props.user.userName ?? "");
  const emailRef = useRef<string>(props.user.email ?? "");
  const telRef = useRef<string>(props.user.tel ?? "");

  const onUpdateAuthHandler = async (value: "admin" | "member" | "manager") => {
    try {
      if (props.user.auth === value) return;
      // 등급은 계정 권한이라 고르는 순간 저장하지 않고 묻는다. 취소하면 고르기 칸을 되돌린다(#2567).
      if (!window.confirm(i18n.t("admin:users.edit.gradeConfirm", { name: props.user.userName || i18n.t("admin:users.edit.thisUser"), grade: i18n.t(AUTH_KEY[value]) }))) return setAuthPickKey((k) => k + 1);
      const { auth } = await UserAPI.UUserAuth({
        params: { uid: props.user._id },
        data: {
          auth: value,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.user.auth = auth;
      props.setUser(props.user);
      setRefresh(true);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  const onUpdateUserNameHandler = async () => {
    try {
      if (props.user.userName === userNameRef.current) return;
      if (userNameRef.current === "") {
        alert(i18n.t("admin:users.edit.nameRequired"));
        return;
      }
      if (!validate("userName", userNameRef.current)) {
        alert(i18n.t("admin:users.edit.nameInvalid"));
        return;
      }
      const { userName } = await UserAPI.UUserName({
        params: { uid: props.user._id },
        data: {
          userName: userNameRef.current,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.user.userName = userName;
      props.setUser(props.user);
      setRefresh(true);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  const onUpdateEmailHandler = async () => {
    try {
      if (props.user.email === emailRef.current) return;
      if (emailRef.current !== "" && !validate("email", emailRef.current)) {
        alert(i18n.t("admin:users.edit.emailInvalid"));
        return;
      }
      const { email } = await UserAPI.UUserEmail({
        params: { uid: props.user._id },
        data: {
          email: emailRef.current !== "" ? emailRef.current : undefined,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.user.email = email;
      props.setUser(props.user);
      setRefresh(true);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  const onUpdateTelHandler = async () => {
    try {
      if (props.user.tel === telRef.current) return;
      if (telRef.current !== "" && !validate("tel", telRef.current)) {
        alert(i18n.t("admin:users.edit.telInvalid"));
        return;
      }
      const { tel } = await UserAPI.UUserTel({
        params: { uid: props.user._id },
        data: {
          tel: telRef.current !== "" ? telRef.current : undefined,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.user.tel = tel;
      props.setUser(props.user);
      setRefresh(true);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  useEffect(() => {
    if (refresh) {
      setRefresh(false);
    }
  }, [refresh]);

  return !refresh ? (
    <div className={style.popup}>
      <div style={{ marginTop: "24px" }}>
        <Select
          key={authPickKey}
          appearence="flat"
          label={i18n.t("admin:c.grade")}
          required
          options={(["member", "manager", "admin"] as const).map((value) => ({ text: i18n.t(AUTH_KEY[value]), value }))}
          defaultSelectedValue={props.user.auth}
          onChange={onUpdateAuthHandler}
        />
      </div>
      <div
        style={{
          marginTop: "24px",
          display: "flex",
          alignItems: "end",
          gap: "12px",
        }}
      >
        <Input
          appearence="flat"
          label={i18n.t("admin:c.name")}
          defaultValue={props.user.userName ?? ""}
          onChange={(e: any) => {
            userNameRef.current = e.target.value;
          }}
        />
        <Button type="ghost" onClick={onUpdateUserNameHandler}>
          {i18n.t("admin:c.edit")}
        </Button>
      </div>
      <div
        style={{
          marginTop: "24px",
          display: "flex",
          alignItems: "end",
          gap: "12px",
        }}
      >
        <Input
          appearence="flat"
          label={i18n.t("admin:c.email")}
          defaultValue={props.user.email ?? ""}
          onChange={(e: any) => {
            emailRef.current = e.target.value;
          }}
        />
        <Button type="ghost" onClick={onUpdateEmailHandler}>
          {i18n.t("admin:c.edit")}
        </Button>
      </div>
      <div
        style={{
          marginTop: "24px",
          display: "flex",
          alignItems: "end",
          gap: "12px",
        }}
      >
        <Input
          appearence="flat"
          label={i18n.t("admin:c.tel")}
          defaultValue={props.user.tel ?? ""}
          onChange={(e: any) => {
            telRef.current = e.target.value;
          }}
        />
        <Button type="ghost" onClick={onUpdateTelHandler}>
          {i18n.t("admin:c.edit")}
        </Button>
      </div>
    </div>
  ) : (
    <></>
  );
}

export default Basic;
