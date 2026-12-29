import { ReactNode, useEffect, useRef, useState } from "react";
import Svg from "assets/svg/Svg";
import style from "./docsSplit.module.scss";

export type TDocsMenuItem = {
  label: string;
  icon?: string;
  danger?: boolean;
  onSelect: () => void;
};

type Props = {
  /** 펼침 단추 안쪽 (기본: ⋯ 아이콘) */
  trigger?: ReactNode;
  triggerClassName?: string;
  label: string;
  items: TDocsMenuItem[];
  /** 메뉴를 펼칠 방향 */
  placement?: "down" | "up";
  align?: "left" | "right";
};

/** 문서 탭(새 디자인)에서 쓰는 작은 펼침 메뉴 */
const DocsMenu = ({
  trigger,
  triggerClassName,
  label,
  items,
  placement = "down",
  align = "right",
}: Props) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (items.length === 0) return null;

  return (
    <div className={style.menuRoot} ref={rootRef}>
      <button
        type="button"
        className={triggerClassName || style.iconBtn}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {trigger || <Svg type="horizontalDots" width="18px" height="18px" />}
      </button>
      {open && (
        <div
          role="menu"
          className={`${style.menu} ${
            placement === "up" ? style.menuUp : ""
          } ${align === "left" ? style.menuLeft : ""}`}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`${style.menuItem} ${
                item.danger ? style.menuItemDanger : ""
              }`}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.icon && (
                <Svg type={item.icon as any} width="16px" height="16px" />
              )}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default DocsMenu;
