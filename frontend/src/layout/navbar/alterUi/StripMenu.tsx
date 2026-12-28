import { useEffect, useRef, useState, type ReactNode } from "react";
import AnswerIcon from "./answerIcons";
import menu from "./AiTask.module.scss";

type Props = {
  label: ReactNode;
  className: string;
  /** 단추를 읽어 주는 이름. 없으면 보이는 글이다. */
  buttonLabel?: string;
  /** 열리는 목록의 이름(읽어 주는 글) */
  ariaLabel: string;
  popup?: "menu" | "dialog";
  disabled?: boolean;
  onOpen?: () => void;
  /** 목록을 오른쪽 끝에 맞춘다(오른쪽 끝의 칩) */
  end?: boolean;
  children: (close: () => void) => ReactNode;
};

/** 입력 상자 안의 단추 하나와 그 위로 열리는 목록. Esc·바깥 누르기로 닫힌다(#2378). */
const StripMenu = ({ label, className, buttonLabel, ariaLabel, popup = "menu", disabled, onOpen, end, children }: Props) => {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      wrap.current?.querySelector<HTMLButtonElement>("button")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const toggle = () => {
    if (!open) onOpen?.();
    setOpen((v) => !v);
  };
  return (
    <span className={menu.modeWrap} ref={wrap}>
      <button type="button" className={className} aria-label={buttonLabel} aria-haspopup={popup} aria-expanded={open} disabled={disabled} onClick={toggle}>
        {label}
        {popup === "menu" ? <AnswerIcon name="up" size={14} /> : null}
      </button>
      {open ? (
        <div className={`${menu.menu} ${menu.modeMenu} ${end ? menu.modeMenuEnd : ""}`} role={popup} aria-label={ariaLabel}>
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </span>
  );
};

export default StripMenu;
