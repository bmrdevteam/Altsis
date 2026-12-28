/**
 * 화면마다 주소가 따로 있는 관리 화면(소유자의 아카데미 목록·공개 템플릿·플랫폼 설정, 관리자의 학교 목록·사용자·양식…)의 메뉴.
 * 모양은 SideMenu와 같다. 휴대폰은 첫 화면(목록) 위에 나머지를 단추로 두고, 나머지에서는 제목을 눌러 목록으로 돌아간다.
 */
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { PanelIcon } from "components/panel/Panel";
import { useAppNavigate } from "hooks/useAppNavigate";
import useNarrow from "hooks/useNarrow";
import MenuColumn from "./MenuColumn";
import { MenuPage } from "./menuPages";
import PageHead from "./PageHead";
import style from "./sideMenu.module.scss";

export type LinkMenuItem = MenuPage & { key: string; label: string };

type Props = {
  label: string;
  /** 첫 항목이 목록 화면이다 */
  items: readonly LinkMenuItem[];
  current: string;
  children: ReactNode;
};

const LinkMenu = ({ label, items, current, children }: Props) => {
  const { t } = useTranslation("common");
  const navigate = useAppNavigate();
  const narrow = useNarrow();
  const [home, ...rest] = items;
  const shown = items.find((item) => item.key === current) ?? home;
  const isHome = shown.key === home.key;

  if (narrow || rest.length === 0) {
    return (
      <div className={style.page}>
        <div className={style.content}>
          <PageHead
            title={shown.label}
            onBack={isHome ? undefined : () => navigate(home.to)}
            backLabel={t("sideMenu.back", { name: shown.label })}
          >
            {isHome && rest.length > 0 && (
              <nav className={style.chips} aria-label={label} data-alter-skip="">
                {rest.map((item) => (
                  <button key={item.key} type="button" className={style.chip} onClick={() => navigate(item.to)}>
                    <PanelIcon small type={item.icon} tone={item.tone} />
                    {item.label}
                  </button>
                ))}
              </nav>
            )}
            {children}
          </PageHead>
        </div>
      </div>
    );
  }

  return (
    <div className={style.page}>
      <MenuColumn
        label={label}
        head={<h2 className={style.sideTitle}>{label}</h2>}
        groups={[{ key: "all", items }]}
        current={shown.key}
        onSelect={(key) => navigate((items.find((item) => item.key === key) ?? home).to)}
      >
        <PageHead title={shown.label}>{children}</PageHead>
      </MenuColumn>
    </div>
  );
};

export default LinkMenu;
