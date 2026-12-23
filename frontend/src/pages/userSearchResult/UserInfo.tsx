import i18n from "i18n";
import { profileSrc } from "utils/avatarFallback";
import style from "style/pages/userSearchResult/userInfo.module.scss";

type Props = {
  user: any;
};

const ROLE_KEYS = {
  student: "pages:userSearchResult.role.student",
  teacher: "pages:userSearchResult.role.teacher",
  parents: "pages:userSearchResult.role.parents",
  admin: "pages:userSearchResult.role.admin",
} as const;
const roleName = (role: string) => (role in ROLE_KEYS ? i18n.t(ROLE_KEYS[role as keyof typeof ROLE_KEYS]) : undefined);

const UserInfo = (props: Props) => {
  const { user } = props;

  if (!user) {
    return <div className={style.user_info} />;
  }

  return (
    <div className={style.user_info}>
      <div className={style.user_profile_img_container}>
        <img
          src={profileSrc(user.profile, user.userName, user._id)}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = user.profile.replace("/thumb/", "/original/");
          }}
          alt=""
        />
      </div>
      <div className={style.user_text}>
        <div className={style.user_name_row}>
          <span className={style.user_name}>{user.userName}</span>
          {user.userId && (
            <span className={style.user_id}>{user.userId}</span>
          )}
        </div>
        <div className={style.user_meta}>
          {user.role === "student" ? (
            <>
              {user.schoolName && (
                <span className={style.user_school}>{user.schoolName}</span>
              )}
              {user.teacherName && (
                <span className={style.user_role}>
                  {i18n.t("pages:userSearchResult.studentOf", { name: user.teacherName })}
                </span>
              )}
            </>
          ) : (
            <>
              {user.schoolName && (
                <span className={style.user_school}>{user.schoolName}</span>
              )}
              <span className={style.user_role}>
                {roleName(user.role)}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default UserInfo;
