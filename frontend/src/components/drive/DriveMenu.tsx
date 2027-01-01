/** 펼치는 메뉴. 넓은 화면은 단추 곁에, 휴대폰은 아래에서 올라오는 판으로 연다. */
import { ReactNode } from "react";
import { createPortal } from "react-dom";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import FloatingPanel from "components/floating/FloatingPanel";
import useMenuPanel from "components/floating/useMenuPanel";
import useNarrow from "hooks/useNarrow";
import style from "./drive.module.scss";

export type TMenuEntry = { key: string; icon: string; label: string; run: () => void; danger?: boolean; /** 이 줄부터 새 묶음이라 위에 줄을 긋는다 */ starts?: boolean };

type Props = {
  entries: TMenuEntry[];
  /** 여는 단추 */
  className: string;
  label?: string;
  children: ReactNode;
  /** 휴대폰 판의 머리(무엇의 메뉴인지) */
  head?: ReactNode;
};

const DriveMenu = ({ entries, className, label, children, head }: Props) => {
  const narrow = useNarrow();
  const { open, toggle, close, anchor, panel: list, onKeyDown } = useMenuPanel();

  const options = (
    <div onKeyDown={onKeyDown} role="menu" aria-label={label}>
      {entries.map((entry) => (
        <button
          key={entry.key}
          type="button"
          role="menuitem"
          className={`${style.menuItem} ${entry.danger ? style.danger : ""} ${entry.starts ? style.menuStarts : ""}`}
          onClick={() => {
            close();
            entry.run();
          }}
        >
          <Svg type={entry.icon} width="20px" height="20px" />
          {entry.label}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={toggle}
      >
        {children}
      </button>
      {open && !narrow && (
        <FloatingPanel anchorRef={anchor} panelRef={list} className={style.menu} minWidth={200} overlap>
          {options}
        </FloatingPanel>
      )}
      {open &&
        narrow &&
        createPortal(
          <div className={style.sheetBack}>
            <div ref={list} className={style.sheet}>
              {head && <div className={style.sheetHead}>{head}</div>}
              {options}
              <button type="button" className={style.srOnly} onClick={close}>
                {i18n.t("boards:drive.menu.close")}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};

export default DriveMenu;
