/**
 * 대화 모드 칩 하나(시안 「챗봇 ▾」·「에이전트 ▾」). 챗봇·에이전트를 칩 두 개로 나란히 두면 화면 스킬 칩과 섞여
 * 무엇이 켜졌는지 헷갈렸다(2026-12-22 선생님 휴대폰 화면). 누르면 두 모드를 고르는 작은 목록이 열린다.
 * 화면 스킬 칩(응답·문서 등)을 켜면 이 칩은 눌리지 않은 꼴이 된다.
 */
import i18n from "i18n";
import StripMenu from "./StripMenu";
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
    <StripMenu label={label(shown)} className={chipClass(shown, pressed)} pressed={pressed} ariaLabel={ariaLabel || i18n.t("alter:mode.aria")} disabled={disabled}>
      {(close) =>
        modes.map((one) => (
          <button
            key={one}
            type="button"
            role="menuitemradio"
            aria-checked={one === shown && pressed}
            className={menu.menuItem}
            onClick={() => {
              close();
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
        ))
      }
    </StripMenu>
  );
};

export default ModeChip;
