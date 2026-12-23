import i18n from "i18n";
import React, { useState, useRef, useEffect } from "react";

import Input from "components/input/Input";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import { useAuth } from "contexts/authContext";

import style from "style/pages/settings/settings.module.scss";
import { profileSrc } from "utils/avatarFallback";

import { validate } from "functions/functions";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import MyCourses from "./MyCourses";

const EmailEditPopup = (props: {
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
}) => {
  const { UserAPI } = useAPIv2();
  const { currentUser, setCurrentUser } = useAuth();
  const emailRef = useRef<string>("");

  useEffect(() => {
    if (currentUser._id) {
      emailRef.current = currentUser.email ?? "";
    }
    return () => {};
  }, [currentUser]);

  const updateHandler = async () => {
    try {
      if (emailRef.current !== "" && !validate("email", emailRef.current)) {
        return alert(i18n.t("settings:user.emailInvalid"));
      }
      const { email } = await UserAPI.UUserEmail({
        params: { uid: currentUser._id },
        data: {
          email: emailRef.current !== "" ? emailRef.current : undefined,
        },
      });
      alert(SUCCESS_MESSAGE);
      setCurrentUser({ ...currentUser, email });
      props.setPopupActive(false);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  return (
    <Popup
      title={i18n.t("settings:user.editEmail")}
      setState={props.setPopupActive}
      closeBtn
      footer={
        <Button type="ghost" onClick={updateHandler}>
          {i18n.t("settings:user.edit")}
        </Button>
      }
    >
      <div className={style.popup_content}>
        <Input
          appearence="flat"
          label={i18n.t("settings:user.email")}
          placeholder={i18n.t("settings:user.emailPlaceholder")}
          type="string"
          onChange={(e: any) => {
            emailRef.current = e.target.value;
          }}
          defaultValue={currentUser.email}
        />
      </div>
    </Popup>
  );
};

const TelEditPopup = (props: {
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
}) => {
  const { UserAPI } = useAPIv2();
  const { currentUser, setCurrentUser } = useAuth();
  const telRef = useRef<string>("");

  useEffect(() => {
    if (currentUser._id) {
      telRef.current = currentUser.tel ?? "";
    }
    return () => {};
  }, [currentUser]);

  const updateHandler = async () => {
    try {
      if (telRef.current !== "" && !validate("tel", telRef.current)) {
        return alert(i18n.t("settings:user.telInvalid"));
      }
      const { tel } = await UserAPI.UUserTel({
        params: { uid: currentUser._id },
        data: {
          tel: telRef.current !== "" ? telRef.current : undefined,
        },
      });
      alert(SUCCESS_MESSAGE);
      setCurrentUser({ ...currentUser, tel });
      props.setPopupActive(false);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  return (
    <Popup
      title={i18n.t("settings:user.editTel")}
      setState={props.setPopupActive}
      closeBtn
      footer={
        <Button type="ghost" onClick={updateHandler}>
          {i18n.t("settings:user.edit")}
        </Button>
      }
    >
      <div className={style.popup_content}>
        <Input
          appearence="flat"
          label={i18n.t("settings:user.tel")}
          placeholder={i18n.t("settings:user.telPlaceholder")}
          type="string"
          onChange={(e: any) => {
            telRef.current = e.target.value;
          }}
          defaultValue={currentUser.tel}
        />
      </div>
    </Popup>
  );
};

const UserSettings = () => {
  const { currentUser, setCurrentUser } = useAuth();
  const { UserAPI } = useAPIv2();

  const [emailEditPopupActive, setEmailEditPopupActive] =
    useState<boolean>(false);
  const [telEditPopupActive, setTelEditPopupActive] = useState<boolean>(false);

  const fileInput = React.useRef<HTMLInputElement | null>(null);

  const handleProfileUploadButtonClick = () => {
    if (fileInput.current) fileInput.current.click();
  };
  const correctForm = /(jpeg|jpg|webp|png)$/;

  const handleProfileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!e.target.files || e.target.files?.length === 0) return;
    if (!e.target.files[0].type.match(correctForm)) {
      alert(i18n.t("settings:user.fileType"));
      return;
    }
    if (e.target.files[0].size > 2 * 1024 * 1024) {
      alert(i18n.t("settings:user.fileSize"));
      return;
    }

    const formData = new FormData();
    formData.append("img", e.target.files[0]);

    try {
      const { profile } = await UserAPI.UUserProfile({ data: formData });
      setCurrentUser({ ...currentUser, profile });
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  return (
    <>
      <div className={style.settings_container}>
        <div className={style.container_title}>{i18n.t("settings:section.user")}</div>

        <div className={style.profile_card}>
          <div className={style.profile_card_left}>
            <div className={style.profile_boxed}>
              <img
                src={profileSrc(currentUser?.profile, currentUser?.userName, currentUser?._id)}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src =
                    currentUser?.profile?.replace("/thumb/", "/original/") ?? "";
                }}
                alt="profile"
              />
              <div
                className={style.profile_overlay}
                onClick={handleProfileUploadButtonClick}
              >
                {i18n.t("settings:user.change")}
              </div>
              <input
                type="file"
                ref={fileInput}
                style={{ display: "none" }}
                onChange={handleProfileChange}
              />
            </div>
          </div>
          <div className={style.profile_card_info}>
            <div className={style.profile_name}>{currentUser.userName}</div>
            <div className={style.profile_id}>{currentUser.userId}</div>
            <div className={style.profile_role}>{currentUser.auth}</div>
          </div>
        </div>

        <div className={style.form_row_end}>
          <Input
            label={i18n.t("settings:user.email")}
            appearence="flat"
            defaultValue={currentUser.email}
            disabled
          />
          <Button
            type="ghost"
            onClick={() => {
              setEmailEditPopupActive(true);
            }}
          >
            {i18n.t("settings:user.edit")}
          </Button>
        </div>
        <div className={style.form_row_end}>
          <Input
            label={i18n.t("settings:user.tel")}
            appearence="flat"
            defaultValue={currentUser.tel}
            disabled
          />
          <Button
            type="ghost"
            onClick={() => {
              setTelEditPopupActive(true);
            }}
          >
            {i18n.t("settings:user.edit")}
          </Button>
        </div>

        <MyCourses />
      </div>
      {emailEditPopupActive && (
        <EmailEditPopup setPopupActive={setEmailEditPopupActive} />
      )}
      {telEditPopupActive && (
        <TelEditPopup setPopupActive={setTelEditPopupActive} />
      )}
    </>
  );
};

export default UserSettings;
