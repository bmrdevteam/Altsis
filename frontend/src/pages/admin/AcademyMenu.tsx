/** 관리자의 아카데미 화면들: 학교 하나에 매이지 않는 것(학교 목록, 전체 사용자, 양식, 플랜, …)을 묶는 메뉴 */
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import LinkMenu, { LinkMenuItem } from "components/sideMenu/LinkMenu";
import { ACADEMY_PAGES, AcademyPageKey } from "components/sideMenu/menuPages";
import { useAuth } from "contexts/authContext";

const AcademyMenu = ({ current, children }: { current: AcademyPageKey; children?: ReactNode }) => {
  const { t } = useTranslation(["admin", "common"]);
  const { currentUser, currentSchool } = useAuth();
  const item = (key: AcademyPageKey, label: string): LinkMenuItem => ({ key, label, ...ACADEMY_PAGES[key] });
  const forms = item("forms", t("common:nav.forms"));

  // 학교 관리자(매니저)는 이 가운데 양식만 쓴다. 메뉴 없이 제목만 보인다
  const items: LinkMenuItem[] =
    currentUser?.auth !== "admin"
      ? [forms]
      : [
          item("schools", t("admin:schools.list")),
          item("users", t("common:nav.users")),
          forms,
          item("plans", t("common:nav.plan")),
          // 소유자가 켠 기능만 메뉴에 있다. 사이드바(SidebarData)와 같은 조건이다
          ...(currentSchool?.academyFeatures?.sitePublishEnabled || current === "site"
            ? [item("site", t("common:nav.website"))]
            : []),
          ...(currentSchool?.academyFeatures?.emailNotifyEnabled || current === "email"
            ? [item("email", t("common:nav.email"))]
            : []),
          item("backup", t("common:nav.backup")),
        ];

  return (
    <LinkMenu label={currentUser?.academyName ?? t("admin:schools.academy")} items={items} current={current}>
      {children}
    </LinkMenu>
  );
};

export default AcademyMenu;
