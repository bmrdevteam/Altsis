import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "contexts/authContext";
import Svg from "assets/svg/Svg";
import style from "style/pages/settings/settings.module.scss";
import { useAppNavigate } from "hooks/useAppNavigate";
import {
  AlterTab,
  DEFAULT_ALTER_TAB,
  isAlterTab,
  isSettingsMenuVisible,
  isStudentOnly,
  resolveSettingsTab,
  SettingsTab,
} from "./settingsTab";

import UserSettings from "./tab/UserSettings";
import NotificationSettings from "./tab/NotificationSettings";
import ThemeSettings from "./tab/ThemeSettings";
import AppInstallPage from "pages/app/Index";
import AlterSettings from "./tab/AlterSettings";
import RoutineSettings from "./tab/RoutineSettings";
import MemorySettings from "./tab/MemorySettings";
import SkillSettings from "./tab/SkillSettings";
import McpSettings from "./tab/McpSettings";
import ConnectionSettings from "./tab/ConnectionSettings";

/**
 * 왼쪽 메뉴. 「alter」는 Alter 칸(기억·스킬·예약 실행·구글 연결·AI 앱 연결) 묶음이다.
 * 계정 → Alter → 화면·기기 순으로 둔다. 계정에 딸린 것(로그인·등록된 학교·언어)은 모두 「사용자 정보」 안에 있다. 이름은 사전(settings:section.<key>)에서 찾는다.
 */
type MenuKey = Exclude<SettingsTab, AlterTab> | "alter";

const sections: { key: MenuKey; icon: string }[] = [
  { key: "user", icon: "profile" },
  { key: "notification", icon: "notification" },
  { key: "alter", icon: "sparkle" },
  { key: "theme", icon: "grid" },
  { key: "app", icon: "addToHome" },
];

const sectionComponents: Record<SettingsTab, JSX.Element> = {
  user: <UserSettings />,
  notification: <NotificationSettings />,
  routine: <RoutineSettings />,
  memory: <MemorySettings />,
  skills: <SkillSettings />,
  mcp: <McpSettings />,
  connections: <ConnectionSettings />,
  theme: <ThemeSettings />,
  app: <AppInstallPage />,
};

const Settings = () => {
  const navigate = useAppNavigate();
  const { t } = useTranslation("settings");
  const { currentUser, currentRegistration } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const open = {
    isParent: currentUser?.isParent === true,
    isStudent: isStudentOnly(currentUser?.auth, currentRegistration?.role),
  };
  const visibleSections = sections.filter((section) =>
    isSettingsMenuVisible(section.key, open)
  );
  const activeSection = resolveSettingsTab(searchParams.get("tab"), open);
  const activeMenu: MenuKey = isAlterTab(activeSection)
    ? "alter"
    : activeSection;

  // 좁은 화면에서는 메뉴가 가로로 넘친다. 주소로 바로 연 칸의 메뉴가 화면 밖에 있지 않게 옮긴다.
  const activeItemRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeMenu]);

  const selectSection = (key: SettingsTab) => {
    if (key === "user") {
      setSearchParams({}, { replace: true });
      return;
    }
    setSearchParams({ tab: key }, { replace: true });
  };

  const selectMenu = (key: MenuKey) => {
    if (key !== "alter") {
      selectSection(key);
      return;
    }
    // 이미 Alter 안에 있으면 보던 칸을 그대로 둔다.
    if (!isAlterTab(activeSection)) selectSection(DEFAULT_ALTER_TAB);
  };

  return (
    <div className={style.settings_page}>
      <aside className={style.settings_sidebar}>
        <div className={style.sidebar_header}>
          <span className={style.sidebar_title}>{t("title")}</span>
        </div>
        <nav className={style.sidebar_nav} aria-label={t("menuLabel")}>
          {visibleSections.map((section) => {
            const active = activeMenu === section.key;
            return (
              <button
                key={section.key}
                ref={active ? activeItemRef : undefined}
                className={`${style.sidebar_item} ${
                  active ? style.sidebar_item_active : ""
                }`}
                onClick={() => selectMenu(section.key)}
                aria-current={active ? "page" : undefined}
                type="button"
              >
                <span className={style.sidebar_icon}>
                  <Svg type={section.icon} width="18px" height="18px" />
                </span>
                <span className={style.sidebar_label}>
                  {t(`section.${section.key}`)}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            className={style.sidebar_item}
            onClick={() => navigate("/guide")}
          >
            <span className={style.sidebar_icon}>
              <Svg type="article" width="18px" height="18px" />
            </span>
            <span className={style.sidebar_label}>{t("guide")}</span>
          </button>
        </nav>
      </aside>

      <main className={style.settings_content}>
        {isAlterTab(activeSection) ? (
          <AlterSettings active={activeSection} onSelect={selectSection}>
            {sectionComponents[activeSection]}
          </AlterSettings>
        ) : (
          sectionComponents[activeSection]
        )}
      </main>
    </div>
  );
};

export default Settings;
