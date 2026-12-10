import { useSearchParams } from "react-router-dom";
import Svg from "assets/svg/Svg";
import style from "style/pages/settings/settings.module.scss";
import { useAppNavigate } from "hooks/useAppNavigate";
import { parseSettingsTab, SettingsTab } from "./settingsTab";

import UserSettings from "./tab/UserSettings";
import SocialLoginSettings from "./tab/SocialLoginSettings";
import SecuritySettings from "./tab/SecuritySettings";
import NotificationSettings from "./tab/NotificationSettings";
import SchoolSettings from "./tab/SchoolSettings";
import ThemeSettings from "./tab/ThemeSettings";
import AppInstallPage from "pages/app/Index";
import RoutineSettings from "./tab/RoutineSettings";
import MemorySettings from "./tab/MemorySettings";
import SkillSettings from "./tab/SkillSettings";
import McpSettings from "./tab/McpSettings";
import ConnectionSettings from "./tab/ConnectionSettings";

const sections = [
  { key: "user", label: "사용자 정보", icon: "profile" },
  { key: "social", label: "소셜 로그인", icon: "google" },
  { key: "security", label: "보안", icon: "gear" },
  { key: "notification", label: "알림", icon: "notification" },
  { key: "routine", label: "예약 실행", icon: "notification" },
  { key: "memory", label: "Alter 기억", icon: "article" },
  { key: "skills", label: "Alter 스킬", icon: "article" },
  { key: "mcp", label: "외부 AI 연결", icon: "article" },
  { key: "connections", label: "외부 연결", icon: "article" },
  { key: "school", label: "등록된 학교", icon: "school" },
  { key: "theme", label: "테마", icon: "grid" },
  { key: "app", label: "앱 설치", icon: "addToHome" },
] as const;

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

  const selectSection = (key: SettingsTab) => {
    if (key === "user") {
      setSearchParams({}, { replace: true });
      return;
    }
    setSearchParams({ tab: key }, { replace: true });
  };

  return (
    <div className={style.settings_page}>
      <aside className={style.settings_sidebar}>
        <div className={style.sidebar_header}>
          <span className={style.sidebar_title}>설정</span>
        </div>
        <nav className={style.sidebar_nav}>
          {sections.map((section) => (
            <button
              key={section.key}
              className={`${style.sidebar_item} ${
                activeSection === section.key ? style.sidebar_item_active : ""
              }`}
              onClick={() => selectSection(section.key)}
              type="button"
            >
              <span className={style.sidebar_icon}>
                <Svg type={section.icon} width="18px" height="18px" />
              </span>
              <span className={style.sidebar_label}>{section.label}</span>
            </button>
          ))}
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
        {sectionComponents[activeSection]}
      </main>
    </div>
  );
};

export default Settings;
