/**
 * 대화 모드 칩 하나(시안 「챗봇 ▾」·「에이전트 ▾」). 챗봇·에이전트를 칩 두 개로 나란히 두면 화면 스킬 칩과 섞여
 * 무엇이 켜졌는지 헷갈렸다(2026-12-22 선생님 휴대폰 화면). 누르면 두 모드를 고르는 작은 목록이 열린다.
 * 화면 스킬 칩(응답·문서 등)을 켜면 이 칩은 눌리지 않은 꼴이 된다.
 * 목록은 Esc·바깥 누르기로 닫힌다(#2378: 칩을 다시 누르거나 고르기 전엔 닫히지 않았다).
 */
import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import menu from "./AiTask.module.scss";

type Props<T extends string> = {
  /** 고를 수 있는 모드(학생은 에이전트 하나). */
  modes: T[];
  /** 지금 모드(챗봇·에이전트가 아니면 챗봇으로 보인다). */
  mode: T;
  /** 화면 스킬 칩이 켜져 있지 않으면 눌린 꼴. */
  pressed: boolean;
  label: (mode: T) => string;
  /** 목록 줄의 이름 아래에 작게 적는 설명 줄. */
  itemHint?: (mode: T) => string[];
  /** 목록 이름(읽어 주는 글). 없으면 「대화 모드」. */
  ariaLabel?: string;
  chipClass: (mode: T, pressed: boolean) => string;
  onPick: (mode: T) => void;
  disabled?: boolean;
};

const ModeChip = <T extends string>({ modes, mode, pressed, label, itemHint, ariaLabel, chipClass, onPick, disabled }: Props<T>) => {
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
  if (!modes.length) return null;
  const shown = modes.includes(mode) ? mode : modes[0];
  if (modes.length === 1) {
    return (
      <button type="button" className={chipClass(shown, pressed)} aria-pressed={pressed} disabled={disabled} onClick={() => onPick(shown)}>
        {label(shown)}
      </button>
    );
  }
  return (
    <span className={menu.modeWrap} ref={wrap}>
      <button type="button" className={chipClass(shown, pressed)} aria-pressed={pressed} aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={() => setOpen((v) => !v)}>
        {label(shown)} ▾
      </button>
      {open ? (
        <div className={`${menu.menu} ${menu.modeMenu}`} role="menu" aria-label={ariaLabel || i18n.t("alter:mode.aria")}>
          {modes.map((one) => (
            <button
              key={one}
              type="button"
              role="menuitemradio"
              aria-checked={one === shown && pressed}
              className={menu.menuItem}
              onClick={() => {
                setOpen(false);
                onPick(one);
              }}
            >
              <span>
                {label(one)}
                {itemHint?.(one).map((line) => (
                  <small key={line} className={menu.modeHint}>
                    {line}
                  </small>
                ))}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
};

export default ModeChip;
