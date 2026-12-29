import i18n from "i18n";
import { useEffect, useRef } from "react";
import Svg from "assets/svg/Svg";
import style from "./alterLibrary.module.scss";

export type TLibraryMenuItem = { key: string; icon: string; label: string; danger?: boolean; onClick: () => void };

/** 「⋯」 단추와 메뉴. 바깥을 누르거나 Esc를 누르면 닫힌다. */
const LibraryMenu = ({ items, open, onOpen, className = "" }: { items: TLibraryMenuItem[]; open: boolean; onOpen: (open: boolean) => void; className?: string }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) onOpenRef.current(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onOpenRef.current(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!items.length) return null;
  const label = i18n.t("pages:alterLibrary.more");
  return (
    <div ref={boxRef} style={{ position: "relative" }} className={className}>
      <button type="button" className={style.iconButton} title={label} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => onOpen(!open)}>
        <Svg type="horizontalDots" width="18px" height="18px" />
      </button>
      {open ? (
        <div className={style.menu} role="menu">
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              className={`${style.menuItem} ${item.danger ? style.menuDanger : ""}`}
              onClick={() => {
                onOpen(false);
                item.onClick();
              }}
            >
              <Svg type={item.icon} width="18px" height="18px" />
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default LibraryMenu;
