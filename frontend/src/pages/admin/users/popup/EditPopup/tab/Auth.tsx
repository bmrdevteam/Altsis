/**
 * @file User Edit Popup Tab Item - SnsId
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

import style from "style/pages/admin/schools.module.scss";

// components
import Button from "components/button/Button";
import Input from "components/input/Input";

import useAPIV2, { ALERT_ERROR } from "hooks/useAPIv2";
import { validate } from "functions/functions";
import { useAuth } from "contexts/authContext";

type Props = {
  user: any;
  setUser: React.Dispatch<any>;
};

function Auth(props: Props) {
  const { UserAPI } = useAPIV2();
  const [refresh, setRefresh] = useState<boolean>(false);

  const { currentUser } = useAuth();
  // 본인 계정은 현재 비밀번호를 확인한다(서버 services/passwordChange.js).
  const isSelf = currentUser?._id === props.user._id;
  const passwordRef = useRef<string>("");
  const currentPasswordRef = useRef<string>("");
  const emailRef = useRef<string>(props.user.snsId?.google ?? "");

  const [isPasswordInputActivated, setIsPasswordInputActivated] =
    useState<boolean>(false);

  const updatePasswordHandler = async () => {
    try {
      if (passwordRef.current.trim() === "") {
        alert(i18n.t("admin:users.edit.passwordRequired"));
        return;
      }
      if (!validate("password", passwordRef.current)) {
        alert(i18n.t("admin:users.edit.passwordInvalid"));
        return;
      }
      await UserAPI.UUserPassword({
        params: { uid: props.user._id },
        data: {
          password: passwordRef.current,
          ...(isSelf && currentPasswordRef.current
            ? { currentPassword: currentPasswordRef.current }
            : {}),
        },
      });
      alert(SUCCESS_MESSAGE);
      setIsPasswordInputActivated(false);
      setRefresh(true);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  const onClickConnectHandler = async () => {
    try {
      if (emailRef.current.trim() === "") {
        alert(i18n.t("admin:users.edit.emailRequired"));
        return;
      }
      const { snsId } = await UserAPI.CGoogleAuth({
        params: { uid: props.user._id },
        data: {
          email: emailRef.current,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.user.snsId = snsId;
      props.setUser(props.user);
      setRefresh(true);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  const onClickDisconnectHandler = async () => {
    const name = props.user.userName || i18n.t("admin:users.edit.thisUser");
    if (!window.confirm(i18n.t("admin:users.edit.googleRemoveConfirm", { name }))) return;
    try {
      const { snsId } = await UserAPI.DGoogleAuth({
        params: { uid: props.user._id },
      });
      alert(SUCCESS_MESSAGE);
      props.user.snsId = snsId;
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
      <div
        style={{
          marginTop: "24px",
          display: "flex",
          alignItems: "end",
          gap: "12px",
        }}
      >
        {!isPasswordInputActivated ? (
          <>
            <Input
              key="passwordInputDisabled"
              style={{ width: "200px" }}
              appearence="flat"
              label={i18n.t("admin:users.edit.localPassword")}
              disabled
              defaultValue="*************"
            />
            <Button
              type="ghost"
              onClick={() => setIsPasswordInputActivated(true)}
            >
              {i18n.t("admin:users.edit.reset")}
            </Button>
          </>
        ) : (
          <>
            {isSelf && (
              <Input
                key="currentPasswordInput"
                appearence="flat"
                label={i18n.t("admin:users.edit.currentPassword")}
                type="password"
                onChange={(e: any) => {
                  currentPasswordRef.current = e.target.value;
                }}
                style={{ width: "200px" }}
              />
            )}
            <Input
              key="passwordInputEnabled"
              appearence="flat"
              label={i18n.t("admin:users.edit.localPassword")}
              onChange={(e: any) => {
                passwordRef.current = e.target.value;
              }}
              style={{ width: "360px" }}
              placeholder={i18n.t("admin:users.edit.passwordHint")}
            />
            <Button type="ghost" onClick={updatePasswordHandler}>
              {i18n.t("admin:c.edit")}
            </Button>
            <Button
              type="ghost"
              onClick={() => {
                passwordRef.current = "";
                currentPasswordRef.current = "";
                setIsPasswordInputActivated(false);
              }}
            >
              {i18n.t("admin:c.cancel")}
            </Button>
          </>
        )}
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
          label={i18n.t("admin:users.edit.google")}
          defaultValue={props.user.snsId?.google ?? ""}
          onChange={(e: any) => {
            emailRef.current = e.target.value;
          }}
          placeholder="example@gmail.com"
        />
        {!props.user.snsId?.google ? (
          <Button type="ghost" onClick={onClickConnectHandler}>
            {i18n.t("admin:c.register")}
          </Button>
        ) : (
          <Button type="ghost" onClick={onClickDisconnectHandler}>
            {i18n.t("admin:c.delete")}
          </Button>
        )}
      </div>
    </div>
  ) : (
    <></>
  );
}

export default Auth;
