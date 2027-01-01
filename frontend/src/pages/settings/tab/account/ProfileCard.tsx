import i18n from "i18n";
import { ChangeEvent, useRef } from "react";
import Button from "components/button/Button";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { schoolLevelOf } from "utils/schoolManager";
import { profileSrc } from "utils/avatarFallback";
import accountStyle from "./account.module.scss";

const PHOTO_TYPE = /(jpeg|jpg|webp|png)$/;
const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

const ProfileCard = () => {
  const { currentUser, setCurrentUser, currentSchool } = useAuth();
  const { UserAPI } = useAPIv2();
  const fileInput = useRef<HTMLInputElement | null>(null);

  const pickPhoto = () => fileInput.current?.click();

  const uploadPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // 같은 파일을 다시 골라도 바뀐 것으로 알리게 비워 둔다.
    event.target.value = "";
    if (!file) return;
    if (!PHOTO_TYPE.test(file.type)) {
      alert(i18n.t("settings:user.fileType"));
      return;
    }
    if (file.size > PHOTO_MAX_BYTES) {
      alert(i18n.t("settings:user.fileSize"));
      return;
    }

    const formData = new FormData();
    formData.append("img", file);
    try {
      const { profile } = await UserAPI.UUserProfile({ data: formData });
      setCurrentUser({ ...currentUser, profile });
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <div className={`${accountStyle.card} ${accountStyle.profile}`}>
      <img
        className={accountStyle.photo}
        src={profileSrc(currentUser?.profile, currentUser?.userName, currentUser?._id)}
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = currentUser?.profile?.replace("/thumb/", "/original/") ?? "";
        }}
        onClick={pickPhoto}
        alt=""
      />
      <div className={accountStyle.profile_info}>
        <div className={accountStyle.profile_name}>{currentUser?.userName}</div>
        <div className={accountStyle.profile_meta}>
          <span>{currentUser?.userId}</span>
          {currentUser?.auth && (
            <span className={accountStyle.profile_auth}>
              {i18n.t(`settings:user.auth.${schoolLevelOf(currentUser, currentSchool?._id)}`)}
            </span>
          )}
        </div>
      </div>
      <div className={accountStyle.action}>
        <Button type="ghost" ariaLabel={i18n.t("settings:user.photoAria")} onClick={pickPhoto}>
          {i18n.t("settings:user.photo")}
        </Button>
      </div>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        ref={fileInput}
        hidden
        onChange={uploadPhoto}
      />
    </div>
  );
};

export default ProfileCard;
