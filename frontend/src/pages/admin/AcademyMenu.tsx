/** 관리자의 아카데미 화면들: 학교 하나에 매이지 않는 것(학교 목록, 전체 사용자, 양식, 플랜, …)을 묶는 메뉴 */
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import LinkMenu, { LinkMenuItem } from "components/sideMenu/LinkMenu";
import { useAuth } from "contexts/authContext";

export type AcademyPageKey = "schools" | "users" | "forms" | "plans" | "site" | "email" | "backup";

const AcademyMenu = ({ current, children }: { current: AcademyPageKey; children?: ReactNode }) => {
  const { t } = useTranslation(["admin", "common"]);
  const { currentUser, currentSchool } = useAuth();
  const forms: LinkMenuItem = { key: "forms", label: t("common:nav.forms"), icon: "article", tone: "orange", to: "/forms" };
  const site: LinkMenuItem = { key: "site", label: t("common:nav.website"), icon: "globe", tone: "violet", to: "/admin/site" };
  const email: LinkMenuItem = { key: "email", label: t("common:nav.email"), icon: "send", tone: "pink", to: "/admin/email" };

  // 학교 관리자(매니저)는 이 가운데 양식만 쓴다. 메뉴 없이 제목만 보인다
  const items: LinkMenuItem[] =
    currentUser?.auth !== "admin"
      ? [forms]
      : [
          { key: "schools", label: t("admin:schools.list"), icon: "school", tone: "blue", to: "/admin/schools/list" },
          { key: "users", label: t("common:nav.users"), icon: "users", tone: "teal", to: "/admin/users" },
          forms,
          { key: "plans", label: t("common:nav.plan"), icon: "analyze", tone: "green", to: "/admin/plans" },
          // 소유자가 켠 기능만 메뉴에 있다. 사이드바(SidebarData)와 같은 조건이다
          ...(currentSchool?.academyFeatures?.sitePublishEnabled || current === "site"
            ? [site]
            : []),
          ...(currentSchool?.academyFeatures?.emailNotifyEnabled || current === "email"
            ? [email]
            : []),
          { key: "backup", label: t("common:nav.backup"), icon: "save", tone: "gray", to: "/admin/backup" },
        ];

  return (
    <LinkMenu label={currentUser?.academyName ?? t("admin:schools.academy")} items={items} current={current}>
      {children}
    </LinkMenu>
  );
};

export default AcademyMenu;
