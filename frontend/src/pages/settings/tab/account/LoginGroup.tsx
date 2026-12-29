import i18n from "i18n";
import { ChangeEvent, forwardRef, useRef, useState } from "react";
import Button from "components/button/Button";
import Input from "components/input/Input";
import Popup from "components/popup/Popup";
import { useAuth } from "contexts/authContext";
import { validate } from "functions/functions";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { AccountGroup, AccountRow } from "./AccountGroup";
import accountStyle from "./account.module.scss";

const PasswordEditPopup = ({ close }: { close: () => void }) => {
  const { UserAPI } = useAPIv2();
  const { currentUser } = useAuth();
  const passwordRef = useRef<string>("");
  const currentPasswordRef = useRef<string>("");

  const save = async () => {
    if (passwordRef.current !== "" && !validate("password", passwordRef.current)) {
      alert(i18n.t("settings:security.passwordRule"));
      return;
    }
    try {
      await UserAPI.UUserPassword({
        params: { uid: currentUser._id },
        data: {
          password: passwordRef.current,
          // 비밀번호가 없는 계정(구글 로그인만)은 비워도 된다. 서버가 판단한다.
          currentPassword: currentPasswordRef.current || undefined,
        },
      });
      alert(SUCCESS_MESSAGE);
      close();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <Popup
      title={i18n.t("settings:security.resetPassword")}
      setState={close}
      closeBtn
      footer={
        <Button type="ghost" onClick={save}>
          {i18n.t("settings:security.resetPassword")}
        </Button>
      }
    >
      <div className={accountStyle.popup_fields}>
        <Input
          appearence="flat"
          label={i18n.t("settings:security.currentPassword")}
          type="password"
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            currentPasswordRef.current = e.target.value;
          }}
        />
        <Input
          appearence="flat"
          label={i18n.t("settings:security.newPassword")}
          placeholder={i18n.t("settings:security.newPasswordPlaceholder")}
          type="password"
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            passwordRef.current = e.target.value;
          }}
          required
        />
      </div>
    </Popup>
  );
};

/** 로그인: 구글 계정(보기만 — 연결은 관리자가 사용자 관리에서 한다)과 비밀번호 */
const LoginGroup = forwardRef<HTMLElement>((_props, ref) => {
  const { currentUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const google = currentUser?.snsId?.google;

  return (
    <>
      <AccountGroup ref={ref} title={i18n.t("settings:security.login")}>
        <AccountRow label="Google">
          {google || (
            <span className={accountStyle.empty}>{i18n.t("settings:security.googleNone")}</span>
          )}
        </AccountRow>
        <AccountRow
          label={i18n.t("settings:security.password")}
          action={
            <Button
              type="ghost"
              ariaLabel={i18n.t("settings:security.resetPassword")}
              onClick={() => setEditing(true)}
            >
              {i18n.t("settings:user.change")}
            </Button>
          }
        />
      </AccountGroup>
      {editing && <PasswordEditPopup close={() => setEditing(false)} />}
    </>
  );
});
LoginGroup.displayName = "LoginGroup";

export default LoginGroup;
