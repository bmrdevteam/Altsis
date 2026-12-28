/**
 * 관리 화면의 왼쪽 메뉴. 가로 탭이 많아 넘치던 화면(소유자의 아카데미, 관리자의 학교)이 쓴다.
 *
 * - 주소 규칙은 가로 탭과 같다(useTabHash): `#키`로 바로 열리고, 예전 이름의 해시도 열린다.
 * - PC: 메뉴가 왼쪽에 늘 보이고 내용은 오른쪽에 바뀐다.
 * - 휴대폰: 해시가 없으면 메뉴 목록, 누르면 그 화면으로 들어간다. 기기의 뒤로 가기로 목록에 돌아온다.
 */
import { ReactNode, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { PanelIcon, Tone } from "components/panel/Panel";
import { TabItem } from "components/tab/tabItems";
import useTabHash from "components/tab/useTabHash";
import { useAppNavigate } from "hooks/useAppNavigate";
import useNarrow from "hooks/useNarrow";
import PageHead from "./PageHead";
import style from "./sideMenu.module.scss";

export type SideMenuItem = TabItem & { icon: string; tone?: Tone; count?: number };

export type SideMenuGroup = {
  key: string;
  label: string;
  items: SideMenuItem[];
  /** 휴대폰 목록에서 이 묶음의 줄 대신 그릴 것(켜고 끄는 스위치). `covers`의 항목은 줄로 또 그리지 않는다 */
  inline?: { covers: readonly string[]; element: ReactNode };
};

type Props = {
  /** 메뉴 맨 위의 이름표와 이름. 누르면 목록으로 간다 */
  mark?: ReactNode;
  title: string;
  /** 이름 아래 작은 글(진행 중인 학기 등) */
  subtitle?: string;
  /** 없으면(돌아갈 목록이 없는 사람) 이름만 보인다 */
  onHome?: () => void;
  groups: readonly SideMenuGroup[];
};

type MenuState = { fromMenu?: boolean } | null;

/** 메뉴 안쪽 화면을 여는 이동. 휴대폰은 기록에 쌓아 뒤로 가기로 돌아오게 한다 */
export const useOpenMenuItem = () => {
  const navigate = useAppNavigate();
  const location = useLocation();
  const narrow = useNarrow();
  return (key: string) =>
    navigate(
      { pathname: location.pathname, search: location.search, hash: key },
      narrow ? { state: { fromMenu: true } } : { replace: true }
    );
};

const SideMenu = ({ mark, title, subtitle, onHome, groups }: Props) => {
  const { t } = useTranslation("common");
  const navigate = useAppNavigate();
  const location = useLocation();
  const narrow = useNarrow();
  const openItem = useOpenMenuItem();
  const pageRef = useRef<HTMLDivElement>(null);

  const items = groups.flatMap((group) => group.items);
  const { shownKey, select } = useTabHash(items, { keepEmpty: narrow });
  const current = items.find((item) => item.key === shownKey);

  // 다른 화면으로 바꾸면 위에서부터 보인다
  useEffect(() => {
    if (pageRef.current) pageRef.current.scrollTop = 0;
  }, [shownKey]);

  const backToMenu = () =>
    (location.state as MenuState)?.fromMenu ? navigate(-1) : select("");

  const name = (
    <>
      {mark}
      <span className={style.homeName}>
        {title}
        {subtitle && <small>{subtitle}</small>}
      </span>
    </>
  );
  const home = onHome ? (
    <button type="button" className={style.home} onClick={onHome} aria-label={t("sideMenu.toList", { name: title })}>
      {narrow && <Svg type="chevronLeft" width="24px" height="24px" />}
      {name}
    </button>
  ) : (
    <div className={style.home}>{name}</div>
  );

  if (narrow) {
    return (
      <div className={style.page} ref={pageRef}>
        <div className={style.content}>
          {current ? (
            <PageHead key={current.key} title={current.label} onBack={backToMenu} backLabel={t("sideMenu.back", { name: current.label })}>
              {current.element}
            </PageHead>
          ) : (
            // 스위치가 함께 있는 본문이라 nav가 아니다. Alter는 nav 안을 메뉴로 보고 읽지 않는다(utils/alterScreenText)
            <section aria-label={title}>
              {home}
              {groups.map((group) => (
                <MenuGroup key={group.key} group={group} onOpen={openItem} />
              ))}
            </section>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={style.page} ref={pageRef}>
      <div className={style.layout}>
        <div className={style.side}>
          <div>
            {/* 어느 학교인지는 Alter도 읽도록 메뉴(nav) 밖에 둔다 */}
            {home}
            <nav aria-label={title} data-alter-skip="">
            {groups.map((group) => (
              <div key={group.key}>
                <h3 className={style.groupTitle}>{group.label}</h3>
                {group.items.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={style.item}
                    aria-current={item.key === shownKey ? "page" : undefined}
                    onClick={() => select(item.key)}
                  >
                    <PanelIcon type={item.icon} tone={item.tone} small />
                    <span className={style.itemName}>{item.label}</span>
                    {item.count !== undefined && <small className={style.count}>{item.count}</small>}
                  </button>
                ))}
              </div>
            ))}
            </nav>
          </div>
        </div>
        <main className={style.content}>
          {current && (
            <PageHead key={current.key} title={current.label}>
              {current.element}
            </PageHead>
          )}
        </main>
      </div>
    </div>
  );
};

const MenuGroup = ({ group, onOpen }: { group: SideMenuGroup; onOpen: (key: string) => void }) => {
  const rows = group.items.filter((item) => !group.inline?.covers.includes(item.key));
  return (
    <div className={style.menuGroup}>
      <h3 className={style.groupTitle}>{group.label}</h3>
      {group.inline?.element}
      {rows.length > 0 && (
        <div className={style.menuFrame}>
          {rows.map((item) => (
            <button key={item.key} type="button" className={style.menuRow} onClick={() => onOpen(item.key)}>
              <PanelIcon type={item.icon} tone={item.tone} />
              <span className={style.menuLabel}>{item.label}</span>
              {item.count !== undefined && <small className={style.count}>{item.count}</small>}
              <Svg type="chevronRight" width="20px" height="20px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default SideMenu;
