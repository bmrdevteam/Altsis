/**
 * 관리 화면의 틀: 왼쪽 메뉴 칸과 내용. SideMenu와 LinkMenu가 함께 쓴다.
 * 휴대폰 너비에서는 메뉴 칸만 빠진다. 틀이 같아 창 너비가 바뀌어도(기기를 돌려도) 내용에 쓰던 글이 남는다.
 * 접으면 아이콘만 남고, 접은 상태는 기기마다 기억해 두 메뉴에 똑같이 쓴다.
 */
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { PanelIcon, Tone } from "components/panel/Panel";
import { SidebarIcon } from "layout/navbar/chatUi/PanelIcons";
import style from "./sideMenu.module.scss";

const FOLDED_KEY = "altsis:adminMenuFolded";

const readFolded = () => {
  try {
    return window.localStorage.getItem(FOLDED_KEY) === "1";
  } catch {
    return false;
  }
};

export type MenuColumnItem = { key: string; label: string; icon: string; tone: Tone; count?: number };

type Props = {
  /** 메뉴의 이름(화면 읽기) */
  label: string;
  /** 단추 옆 맨 윗줄. 접으면 글은 숨고 이름표만 남는다 */
  head: ReactNode;
  groups: readonly { key: string; label?: string; items: readonly MenuColumnItem[] }[];
  current?: string;
  onSelect: (key: string) => void;
  /** 휴대폰 너비: 메뉴 칸 없이 내용만 */
  narrow?: boolean;
  /** 메뉴 오른쪽의 내용 */
  children: ReactNode;
};

const MenuColumn = ({ label, head, groups, current, onSelect, narrow = false, children }: Props) => {
  const { t } = useTranslation("common");
  const [folded, setFolded] = useState(readFolded);
  const toggle = () => {
    try {
      window.localStorage.setItem(FOLDED_KEY, folded ? "0" : "1");
    } catch {
      // 저장하지 못해도 이번 화면에서는 접힌다
    }
    setFolded(!folded);
  };
  const toggleLabel = folded ? t("sideMenu.unfold") : t("sideMenu.fold");

  return (
    <div className={narrow ? undefined : `${style.layout} ${folded ? style.folded : ""}`}>
      {!narrow && (
        <div className={style.side}>
          <div>
            <div className={style.sideHead}>
              {/* 어느 학교인지는 Alter도 읽도록 메뉴(nav) 밖에 둔다 */}
              {head}
              <button
                type="button"
                className={style.fold}
                aria-label={toggleLabel}
                title={toggleLabel}
                aria-expanded={!folded}
                onClick={toggle}
              >
                <SidebarIcon collapsed={folded} />
              </button>
            </div>
            <nav aria-label={label} data-alter-skip="">
              {groups.map((group) => (
                <div key={group.key} className={style.sideGroup}>
                  {group.label && <h3 className={style.groupTitle}>{group.label}</h3>}
                  {group.items.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={style.item}
                      title={folded ? item.label : undefined}
                      aria-current={item.key === current ? "page" : undefined}
                      onClick={() => onSelect(item.key)}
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
      )}
      <main className={style.content}>{children}</main>
    </div>
  );
};

export default MenuColumn;
