import i18n from "i18n";
import { ChangeEvent, useRef, useState } from "react";
import Button from "components/button/Button";
import Input from "components/input/Input";
import Popup from "components/popup/Popup";
import { useAuth } from "contexts/authContext";
import { validate } from "functions/functions";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { AccountGroup, AccountRow } from "./AccountGroup";
import accountStyle from "./account.module.scss";

type ContactField = "email" | "tel";

/** 화면 글은 그릴 때 찾는다(언어가 바뀔 수 있어 상수에 담지 않는다). */
const contactText = (field: ContactField) =>
  field === "email"
    ? {
        label: i18n.t("settings:user.email"),
        title: i18n.t("settings:user.editEmail"),
        placeholder: i18n.t("settings:user.emailPlaceholder"),
        invalid: i18n.t("settings:user.emailInvalid"),
      }
    : {
        label: i18n.t("settings:user.tel"),
        title: i18n.t("settings:user.editTel"),
        placeholder: i18n.t("settings:user.telPlaceholder"),
        invalid: i18n.t("settings:user.telInvalid"),
      };

const ContactEditPopup = ({ field, close }: { field: ContactField; close: () => void }) => {
  const { UserAPI } = useAPIv2();
  const { currentUser, setCurrentUser } = useAuth();
  const text = contactText(field);
  const valueRef = useRef<string>(currentUser[field] ?? "");

  const save = async () => {
    const value = valueRef.current;
    if (value !== "" && !validate(field, value)) {
      alert(text.invalid);
      return;
    }
    const params = { uid: currentUser._id };
    try {
      const saved =
        field === "email"
          ? await UserAPI.UUserEmail({ params, data: { email: value || undefined } })
          : await UserAPI.UUserTel({ params, data: { tel: value || undefined } });
      alert(SUCCESS_MESSAGE);
      setCurrentUser({ ...currentUser, ...saved });
      close();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <Popup
      title={text.title}
      setState={close}
      closeBtn
      footer={
        <Button type="ghost" onClick={save}>
          {i18n.t("settings:user.edit")}
        </Button>
      }
    >
      <div className={accountStyle.popup_fields}>
        <Input
          appearence="flat"
          label={text.label}
          placeholder={text.placeholder}
          type="string"
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            valueRef.current = e.target.value;
          }}
          defaultValue={currentUser[field]}
        />
      </div>
    </Popup>
  );
};

/** 연락처: 이메일과 전화번호 */
const ContactGroup = () => {
  const { currentUser } = useAuth();
  const [editing, setEditing] = useState<ContactField | null>(null);

  const row = (field: ContactField) => {
    const text = contactText(field);
    return (
      <AccountRow
        label={text.label}
        action={
          <Button type="ghost" ariaLabel={text.title} onClick={() => setEditing(field)}>
            {i18n.t("settings:user.edit")}
          </Button>
        }
      >
        {currentUser?.[field]}
      </AccountRow>
    );
  };

  return (
    <>
      <AccountGroup title={i18n.t("settings:user.contact")}>
        {row("email")}
        {row("tel")}
      </AccountGroup>
      {editing && <ContactEditPopup field={editing} close={() => setEditing(null)} />}
    </>
  );
};

export default ContactGroup;
