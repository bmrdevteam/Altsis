/** 펼치는 메뉴. 넓은 화면은 단추 곁에, 휴대폰은 아래에서 올라오는 판으로 연다. */
import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import FloatingPanel from "components/floating/FloatingPanel";
import useNarrow from "./useNarrow";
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
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement | null>(null);

  const close = () => {
    setOpen(false);
    anchor.current?.focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    // 띄운 판이 자리를 잡은 다음에 초점을 옮긴다.
    const frame = requestAnimationFrame(() => list.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus());
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!list.current?.contains(target) && !anchor.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("mousedown", outside);
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      close();
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const options = Array.from(list.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    const at = options.indexOf(document.activeElement as HTMLElement);
    options[(at + step + options.length) % options.length]?.focus();
  };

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
        onClick={() => setOpen(!open)}
      >
        {children}
      </button>
      {open && !narrow && (
        <FloatingPanel anchorRef={anchor} panelRef={list} className={style.menu} minWidth={200}>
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
