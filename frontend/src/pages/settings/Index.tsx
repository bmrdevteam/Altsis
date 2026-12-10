import { useSearchParams } from "react-router-dom";
import Svg from "assets/svg/Svg";
import style from "style/pages/settings/settings.module.scss";
import { useAppNavigate } from "hooks/useAppNavigate";
import {
  AlterTab,
  DEFAULT_ALTER_TAB,
  isAlterTab,
  parseSettingsTab,
  SettingsTab,
} from "./settingsTab";

import UserSettings from "./tab/UserSettings";
import SocialLoginSettings from "./tab/SocialLoginSettings";
import SecuritySettings from "./tab/SecuritySettings";
import NotificationSettings from "./tab/NotificationSettings";
import SchoolSettings from "./tab/SchoolSettings";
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
 * 계정 → Alter → 화면·기기 순으로 둔다.
 */
type MenuKey = Exclude<SettingsTab, AlterTab> | "alter";

const sections: { key: MenuKey; label: string; icon: string }[] = [
  { key: "user", label: "사용자 정보", icon: "profile" },
  { key: "social", label: "소셜 로그인", icon: "google" },
  { key: "security", label: "보안", icon: "gear" },
  { key: "notification", label: "알림", icon: "notification" },
  { key: "alter", label: "Alter", icon: "sparkle" },
  { key: "school", label: "등록된 학교", icon: "school" },
  { key: "theme", label: "테마", icon: "grid" },
  { key: "app", label: "앱 설치", icon: "addToHome" },
];

const sectionComponents: Record<SettingsTab, JSX.Element> = {
  user: <UserSettings />,
  social: <SocialLoginSettings />,
  security: <SecuritySettings />,
  notification: <NotificationSettings />,
  routine: <RoutineSettings />,
  memory: <MemorySettings />,
  skills: <SkillSettings />,
  mcp: <McpSettings />,
  connections: <ConnectionSettings />,
  school: <SchoolSettings />,
  theme: <ThemeSettings />,
  app: <AppInstallPage />,
};

const Settings = () => {
  const navigate = useAppNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = parseSettingsTab(searchParams.get("tab"));
  const activeMenu: MenuKey = isAlterTab(activeSection)
    ? "alter"
    : activeSection;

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
          <span className={style.sidebar_title}>설정</span>
        </div>
        <nav className={style.sidebar_nav} aria-label="설정 메뉴">
          {sections.map((section) => {
            const active = activeMenu === section.key;
            return (
              <button
                key={section.key}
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
                <span className={style.sidebar_label}>{section.label}</span>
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
            <span className={style.sidebar_label}>Altsis 안내</span>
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
