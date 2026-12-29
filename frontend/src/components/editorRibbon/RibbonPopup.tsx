import { ReactNode, useEffect, useRef, useState } from "react";
import FloatingPanel from "components/floating/FloatingPanel";
import RibbonButton from "./RibbonButton";
import style from "./ribbon.module.scss";

type Props = {
  icon: string;
  label: string;
  width: number;
  on?: boolean;
  /** 판 안의 내용. close로 닫는다 */
  children: (close: () => void) => ReactNode;
};

/** 누르면 값을 적는 판이 단추 아래에 펼쳐지는 도구 */
const RibbonPopup = ({ icon, label, width, on, children }: Props) => {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    // 띄운 판은 자리를 잡은 뒤에야 초점을 받는다(autoFocus로는 받지 못한다)
    const focusing = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("input, textarea")?.focus());
    const outside = ({ target }: PointerEvent) => {
      if (!panel.current?.contains(target as Node) && !anchor.current?.contains(target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
    };
    // 시트 엔진은 누름을 제 안에서 멈추므로 먼저 듣는다
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(focusing);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span ref={anchor}>
      <RibbonButton icon={icon} label={label} on={on} expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <FloatingPanel anchorRef={anchor} panelRef={panel} className={style.panel} role="dialog" minWidth={width} maxWidth={width}>
          {children(() => setOpen(false))}
        </FloatingPanel>
      )}
    </span>
  );
};

export default RibbonPopup;
