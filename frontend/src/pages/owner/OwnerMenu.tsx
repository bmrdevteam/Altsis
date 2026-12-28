/** 소유자의 첫 화면들: 아카데미 하나에 매이지 않는 것(아카데미 목록, 공개 템플릿, 플랫폼 설정)을 묶는 메뉴 */
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import LinkMenu from "components/sideMenu/LinkMenu";

export type OwnerPageKey = "academies" | "templates" | "platform";

const OwnerMenu = ({ current, children }: { current: OwnerPageKey; children?: ReactNode }) => {
  const { t } = useTranslation(["owner", "common"]);
  return (
    <LinkMenu
      label={t("common:nav.owner")}
      current={current}
      items={[
        { key: "academies", label: t("owner:list.title"), icon: "school", tone: "blue", to: "/owner/academies" },
        { key: "templates", label: t("owner:public.title"), icon: "article", tone: "orange", to: "/owner/templates" },
        { key: "platform", label: t("common:nav.platform"), icon: "gear", tone: "gray", to: "/owner/platform" },
      ]}
    >
      {children}
    </LinkMenu>
  );
};

export default OwnerMenu;
