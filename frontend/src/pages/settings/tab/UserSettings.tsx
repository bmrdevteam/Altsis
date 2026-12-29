import i18n from "i18n";
import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import style from "style/pages/settings/settings.module.scss";
import { accountSectionOf } from "../settingsTab";
import ContactGroup from "./account/ContactGroup";
import LanguageGroup from "./account/LanguageGroup";
import LoginGroup from "./account/LoginGroup";
import ProfileCard from "./account/ProfileCard";
import SchoolGroup from "./account/SchoolGroup";

/** 설정 › 사용자 정보: 프로필, 연락처, 로그인, 등록된 학교, 언어를 한 화면에 둔다. */
const UserSettings = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const section = accountSectionOf(searchParams.get("tab"));
  const sectionRef = useRef<HTMLElement | null>(null);

  // 따로 있던 칸의 주소(?tab=security 등)로 들어오면 그 묶음을 보이는 자리로 옮긴다.
  useEffect(() => {
    if (section) sectionRef.current?.scrollIntoView({ block: "start" });
  }, [section]);

  return (
    <div className={style.settings_container}>
      <h2 className={style.container_title}>{i18n.t("settings:section.user")}</h2>
      <ProfileCard />
      <ContactGroup />
      <LoginGroup ref={section === "login" ? sectionRef : undefined} />
      <SchoolGroup ref={section === "school" ? sectionRef : undefined} />
      <LanguageGroup
        ref={section === "language" ? sectionRef : undefined}
        // 언어가 바뀌면 화면을 새로 그린다(I18nSync). 누르던 자리로 돌아오게 주소에 남긴다.
        onSaved={() => setSearchParams({ tab: "language" }, { replace: true })}
      />
    </div>
  );
};

export default UserSettings;
