/**
 * 대화 모드 칩 하나(시안 「챗봇 ▾」·「에이전트 ▾」). 챗봇·에이전트를 칩 두 개로 나란히 두면 화면 스킬 칩과 섞여
 * 무엇이 켜졌는지 헷갈렸다(2026-12-22 선생님 휴대폰 화면). 누르면 두 모드를 고르는 작은 목록이 열린다.
 * 화면 스킬 칩(응답·문서 등)을 켜면 이 칩은 눌리지 않은 꼴이 된다.
 */
import { useState } from "react";
import type { TAlterSkillId } from "contexts/alterContext";
import menu from "./AiTask.module.scss";

type Props = {
  /** 고를 수 있는 모드(학생은 에이전트 하나). */
  modes: TAlterSkillId[];
  /** 지금 모드(챗봇·에이전트가 아니면 챗봇으로 보인다). */
  mode: TAlterSkillId;
  /** 화면 스킬 칩이 켜져 있지 않으면 눌린 꼴. */
  pressed: boolean;
  label: (mode: TAlterSkillId) => string;
  chipClass: (mode: TAlterSkillId, pressed: boolean) => string;
  onPick: (mode: TAlterSkillId) => void;
  disabled?: boolean;
};

const ModeChip = ({ modes, mode, pressed, label, chipClass, onPick, disabled }: Props) => {
  const [open, setOpen] = useState(false);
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
    <span className={menu.modeWrap}>
      <button type="button" className={chipClass(shown, pressed)} aria-pressed={pressed} aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={() => setOpen((v) => !v)}>
        {label(shown)} ▾
      </button>
      {open ? (
        <div className={`${menu.menu} ${menu.modeMenu}`} role="menu" aria-label="대화 모드">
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
              <span>{label(one)}</span>
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
};

export default ModeChip;
