/** 소유자의 첫 화면들: 아카데미 하나에 매이지 않는 것(아카데미 목록, 사용량, 공개 템플릿, 키 관리, 플랫폼 설정)을 묶는 메뉴 */
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import LinkMenu from "components/sideMenu/LinkMenu";
import { OWNER_PAGES, OwnerPageKey } from "components/sideMenu/menuPages";

const OwnerMenu = ({ current, children }: { current: OwnerPageKey; children?: ReactNode }) => {
  const { t } = useTranslation(["owner", "common"]);
  return (
    <LinkMenu
      label={t("common:nav.owner")}
      current={current}
      items={[
        { key: "academies", label: t("owner:list.title"), ...OWNER_PAGES.academies },
        { key: "usage", label: t("owner:usage.title"), ...OWNER_PAGES.usage },
        { key: "templates", label: t("owner:public.title"), ...OWNER_PAGES.templates },
        { key: "keys", label: t("owner:keys.title"), ...OWNER_PAGES.keys },
        { key: "platform", label: t("common:nav.platform"), ...OWNER_PAGES.platform },
      ]}
    >
      {children}
    </LinkMenu>
  );
};

export default OwnerMenu;
