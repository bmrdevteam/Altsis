import i18n from "i18n";
import { useRef, useState } from "react";
import style from "style/pages/settings/settings.module.scss";
import Svg from "assets/svg/Svg";

import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

import Popup from "components/popup/Popup";
import Input from "components/input/Input";
import Button from "components/button/Button";
import { validate } from "functions/functions";
import { useAuth } from "contexts/authContext";

const PasswordEditPopup = (props: {
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
}) => {
  const { UserAPI } = useAPIv2();
  const { currentUser } = useAuth();
  const passwordRef = useRef<string>("");
  const currentPasswordRef = useRef<string>("");

  const updateHandler = async () => {
    try {
      if (
        passwordRef.current !== "" &&
        !validate("password", passwordRef.current)
      ) {
        return alert(
          i18n.t("settings:security.passwordRule")
        );
      }

      await UserAPI.UUserPassword({
        params: { uid: currentUser._id },
        data: {
          password: passwordRef.current,
          // 비밀번호가 없는 계정(구글 로그인만)은 비워도 된다. 서버가 판단한다.
          currentPassword: currentPasswordRef.current || undefined,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.setPopupActive(false);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  return (
    <Popup
      title={i18n.t("settings:security.resetPassword")}
      setState={props.setPopupActive}
      closeBtn
      footer={
        <Button type="ghost" onClick={updateHandler}>
          {i18n.t("settings:security.resetPassword")}
        </Button>
      }
    >
      <div className={style.popup_content_mt}>
        <Input
          appearence="flat"
          label={i18n.t("settings:security.currentPassword")}
          type="password"
          onChange={(e: any) => {
            currentPasswordRef.current = e.target.value;
          }}
        />
      </div>
      <div className={style.popup_content_mt}>
        <Input
          appearence="flat"
          label={i18n.t("settings:security.newPassword")}
          placeholder={i18n.t("settings:security.newPasswordPlaceholder")}
          type="password"
          onChange={(e: any) => {
            passwordRef.current = e.target.value;
          }}
          required
        />
      </div>
    </Popup>
  );
};

const SecuritySettings = () => {
  const [passwordEditPopupActive, setPasswordEditPopupActive] =
    useState<boolean>(false);

  return (
    <>
      <div className={style.settings_container}>
        <div className={style.container_title}>{i18n.t("settings:security.title")}</div>
        <div className={style.setting_item}>
          <div className={style.info}>
            <label className={style.label}>{i18n.t("settings:security.resetPassword")}</label>
            <span className={style.description}>
              {i18n.t("settings:security.resetPasswordHelp")}
            </span>
          </div>
          <div className={`${style.controls} ${style.controls_centered}`}>
            <div
              className={style.chevron_button}
              onClick={() => {
                setPasswordEditPopupActive(true);
              }}
            >
              <Svg type="chevronRight" />
            </div>
          </div>
        </div>
      </div>
      {passwordEditPopupActive && (
        <PasswordEditPopup setPopupActive={setPasswordEditPopupActive} />
      )}
    </>
  );
};

export default SecuritySettings;
