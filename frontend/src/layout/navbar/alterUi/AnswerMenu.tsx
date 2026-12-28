import i18n from "i18n";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import style from "./AnswerActions.module.scss";

export type TAnswerMenuItem = {
  key: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  /** 이 항목 앞에 가름줄 */
  divided?: boolean;
  /** 되돌릴 수 없는 일(버리기)은 붉게 */
  danger?: boolean;
  /** 휴대폰 시트에서 맨 위의 큰 단추로(복사·선택·다시) */
  tile?: boolean;
};

type Props = {
  /** 메뉴를 띄울 화면 좌표(길게 누른 자리, 또는 '…' 단추 아래) */
  at: { x: number; y: number };
  items: TAnswerMenuItem[];
  onClose: () => void;
  /** 메뉴 맨 위에 보일 이름(예: 초안 제목). 무엇의 메뉴인지 알게 한다. */
  title?: string;
  /** 휴대폰: 누른 자리 대신 화면 아래에서 올라온다. */
  sheet?: boolean;
};

const MARGIN = 8;
/** 길게 눌러 메뉴가 뜬 뒤 손을 떼며 생기는 클릭은 메뉴를 닫거나 항목을 누르지 않는다. */
export const MENU_SETTLE_MS = 350;

/** 화면 밖으로 나가지 않게 자리를 맞춘다. 아래 자리가 모자라면 누른 자리 위로 띄운다. */
export const placeMenu = (at: { x: number; y: number }, size: { w: number; h: number }, view: { w: number; h: number }) => {
  const left = Math.max(MARGIN, Math.min(at.x, view.w - size.w - MARGIN));
  const below = at.y + MARGIN;
  const top = below + size.h <= view.h - MARGIN ? below : Math.max(MARGIN, at.y - size.h - MARGIN);
  return { left, top };
};

/**
 * 답을 길게 누르거나 '…'를 눌렀을 때 뜨는 메뉴. 뒤는 살짝 어둡게 하고, 밖을 누르거나 Esc로 닫는다.
 * 키보드로 위아래 움직이고, 닫으면 연 자리로 포커스를 돌린다.
 */
export const AnswerMenu = ({ at, items, onClose, title, sheet }: Props) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const returnTo = useRef<Element | null>(typeof document !== "undefined" ? document.activeElement : null);
  const openedAt = useRef(Date.now());
  const settled = () => Date.now() - openedAt.current >= MENU_SETTLE_MS;

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el || sheet) return;
    const rect = el.getBoundingClientRect();
    setPos(placeMenu(at, { w: rect.width || 240, h: rect.height || items.length * 48 }, { w: window.innerWidth, h: window.innerHeight }));
  }, [at, items.length, sheet]);

  useEffect(() => {
    menuRef.current?.querySelector<HTMLButtonElement>("[role='menuitem']")?.focus();
    const back = returnTo.current;
    return () => {
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
  }, []);

  const move = (delta: number) => {
    const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("[role='menuitem']") || []);
    if (!buttons.length) return;
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(idx + delta + buttons.length) % buttons.length].focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      onClose();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    }
  };

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={style.menuLayer}>
      <button type="button" className={style.menuBackdrop} aria-label={i18n.t("alter:answer.closeMenu")} tabIndex={-1} onClick={() => settled() && onClose()} />
      <div
        ref={menuRef}
        className={sheet ? `${style.menu} ${style.menuSheet}` : style.menu}
        role="menu"
        aria-label={title ? i18n.t("alter:answer.namedMenu", { title }) : i18n.t("alter:answer.menu")}
        style={sheet ? undefined : pos ? { left: pos.left, top: pos.top } : { left: at.x, top: at.y, visibility: "hidden" }}
        onKeyDown={onKeyDown}
      >
        {sheet ? <div className={style.sheetHandle} aria-hidden /> : null}
        {title ? <div className={style.menuTitle}>{title}</div> : null}
        {items.map((item) => (
          <div key={item.key} className={sheet && item.tile ? style.menuTile : undefined}>
            {item.divided ? <div className={style.menuDivider} role="separator" /> : null}
            <button
              type="button"
              role="menuitem"
              className={item.danger ? `${style.menuItem} ${style.menuItemDanger}` : style.menuItem}
              onClick={(event) => {
                // 키보드(Enter·Space)로 누른 것은 detail이 0이라 바로 받는다.
                if (event.detail > 0 && !settled()) return;
                onClose();
                item.onSelect();
              }}
            >
              <span className={style.menuIcon} aria-hidden>
                {item.icon}
              </span>
              {item.label}
            </button>
          </div>
        ))}
      </div>
    </div>,
    document.body
  );
};

export default AnswerMenu;
