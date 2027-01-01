/** 문서 화면의 톱니 메뉴: 가끔 쓰는 일(문서 관리·발급 설정)을 한 단추에 모은다. */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import FloatingPanel from "components/floating/FloatingPanel";
import { useEffect, useRef, useState } from "react";
import style from "style/pages/docs/docs.module.scss";

type Props = {
  items: { key: string; label: string; onClick: () => void }[];
};

const DocsSettingsMenu = ({ items }: Props) => {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!anchorRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      anchorRef.current?.querySelector("button")?.focus();
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={anchorRef}>
      <button
        type="button"
        className={`${style.actBtn} ${style.actIcon}`}
        aria-label={i18n.t("pages:docs.settings")}
        title={i18n.t("pages:docs.settings")}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Svg type="settings" />
      </button>
      {open && (
        <FloatingPanel anchorRef={anchorRef} panelRef={panelRef} className={style.menu} minWidth={200} maxWidth={240} overlap>
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
            >
              {item.label}
            </button>
          ))}
        </FloatingPanel>
      )}
    </div>
  );
};

export default DocsSettingsMenu;
