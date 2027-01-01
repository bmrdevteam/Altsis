/** 표 위의 줄: 찾기 칸, 화면이 더하는 단추, 쪽 넘기기, ⋯. 표가 옆으로 넘쳐도 함께 밀리지 않게 넘기는 상자 밖에 둔다. */
import i18n from "i18n";
import { ReactNode } from "react";
import Svg from "assets/svg/Svg";
import TablePager from "components/tablePager/TablePager";
import useOutsideClick from "hooks/useOutsideClick";
import style from "./table.module.scss";

type TMenu = { onClick: () => void; label: string };
type Props = {
  /** 찾기 칸. 없으면 그리지 않는다 */
  search?: {
    value: string;
    placeholder: string;
    onChange: (value: string) => void;
    /** 돋보기를 붙인 칸으로 그린다 */
    icon: boolean;
  };
  extra?: ReactNode;
  pager: React.ComponentProps<typeof TablePager>;
  menus: TMenu[];
};

const TableControls = ({ search, extra, pager, menus }: Props) => {
  const more = useOutsideClick();

  return (
    <div className={`${style.control} ${search ? "" : style.control_pager_only}`}>
      {search?.icon && (
        <div className={style.search_wrap}>
          <span className={style.search_icon} aria-hidden>
            <Svg type="search" width="16px" height="16px" />
          </span>
          <input
            className={style.search_external}
            type="search"
            placeholder={search.placeholder}
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            aria-label={i18n.t("common:ui.table.search")}
          />
        </div>
      )}
      {search && !search.icon && (
        <input
          className={style.search}
          type="text"
          placeholder={search.placeholder}
          value={search.value}
          onChange={(e) => search.onChange(e.target.value)}
        />
      )}
      {extra}
      <TablePager {...pager} />
      <div className={style.more} ref={more.RefObject}>
        <button type="button" className={style.more_button} aria-label={i18n.t("common:ui.table.more")} aria-expanded={more.active} onClick={more.handleOnClick}>
          <Svg type="horizontalDots" width="20px" height="20px" />
        </button>
        {more.active && (
          <div className={style.menu_container}>
            {menus.map((menu) => (
              <button type="button" key={menu.label} className={style.menu_item} onClick={menu.onClick}>
                {menu.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default TableControls;
