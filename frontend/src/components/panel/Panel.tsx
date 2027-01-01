/**
 * 관리 화면(소유자·아카데미·학교)의 틀과 줄. 모든 화면이 이 부품으로 같은 치수를 쓴다.
 *
 * <Panel title="이메일">
 *   <PanelRow label="주소">…</PanelRow>
 *   <SwitchRow label="보드" checked={on} onChange={save} />
 * </Panel>
 */
import { ButtonHTMLAttributes, ReactNode } from "react";
import Svg from "assets/svg/Svg";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import style from "./panel.module.scss";

/** 아이콘 칸의 색. 기능의 갈래를 나타낸다(뜻이 있는 상태 색이 아니다) */
export type Tone = "gray" | "blue" | "green" | "orange" | "red" | "violet" | "teal" | "pink";

/** small: PC 왼쪽 메뉴처럼 줄이 낮은 곳 */
export const PanelIcon = ({ type, tone = "gray", small }: { type: string; tone?: Tone; small?: boolean }) => (
  <span
    className={`${style.icon} ${small ? style.small : ""} ${tone === "gray" ? "" : style[tone]}`}
    aria-hidden="true"
  >
    <Svg type={type} width="20px" height="20px" />
  </span>
);

type PanelProps = {
  title?: ReactNode;
  /** 제목 바로 옆의 단추 */
  actions?: ReactNode;
  /** 스스로 틀을 그리는 내용이면 틀을 겹치지 않는다 */
  bare?: boolean;
  children: ReactNode;
};

const Panel = ({ title, actions, bare, children }: PanelProps) => (
  <section className={style.panel}>
    {(title || actions) && (
      <div className={style.head}>
        {title && <h3 className={style.title}>{title}</h3>}
        {actions}
      </div>
    )}
    {bare ? children : <div className={style.frame}>{children}</div>}
  </section>
);

type RowProps = {
  icon?: string;
  tone?: Tone;
  label: ReactNode;
  hint?: ReactNode;
  /** 이름 바로 뒤에 붙는 것(안내 아이콘) */
  aside?: ReactNode;
  /** 이름이 가리키는 칸의 id */
  htmlFor?: string;
  /** 입력 칸이 있는 줄: 휴대폰에서 칸을 이름 아래로 내린다 */
  wide?: boolean;
  children?: ReactNode;
};

export const PanelRow = ({ icon, tone, label, hint, aside, htmlFor, wide, children }: RowProps) => (
  <div className={`${style.row} ${wide ? style.wide : ""}`}>
    {icon && <PanelIcon type={icon} tone={tone} />}
    <span className={style.text}>
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : label}
      {aside}
      {hint && <small>{hint}</small>}
    </span>
    {children !== undefined && <span className={style.control}>{children}</span>}
  </div>
);

type SwitchRowProps = Omit<RowProps, "children" | "htmlFor" | "label"> & {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  /** 있으면 스위치 옆에 화살표를 둔다. 눌러 그 기능의 화면을 연다 */
  onOpen?: () => void;
  openLabel?: string;
  /** 화살표가 없어도 그 자리를 비워 스위치의 세로줄을 맞춘다 */
  reserveOpen?: boolean;
};

export const SwitchRow = ({ checked, disabled, onChange, onOpen, openLabel, reserveOpen, ...row }: SwitchRowProps) => (
  <PanelRow {...row}>
    <ToggleSwitch large ariaLabel={row.label} checked={checked} disabled={disabled} onChange={onChange} />
    {!onOpen && reserveOpen && <span className={style.open} aria-hidden="true" />}
    {onOpen && (
      <button type="button" className={style.open} aria-label={openLabel ?? row.label} onClick={onOpen}>
        <Svg type="chevronRight" width="20px" height="20px" />
      </button>
    )}
  </PanelRow>
);

type PanelButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "primary" | "danger" };

export const PanelButton = ({ kind, className = "", ...button }: PanelButtonProps) => (
  <button type="button" {...button} className={`${style.button} ${kind ? style[kind] : ""} ${className}`} />
);

type SegmentedProps<T extends string> = {
  label: string;
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  onChange: (next: T) => void;
};

export const Segmented = <T extends string>({ label, value, options, onChange }: SegmentedProps<T>) => (
  <span className={style.segmented} role="group" aria-label={label}>
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        aria-pressed={option.value === value}
        disabled={option.disabled}
        onClick={() => option.value !== value && onChange(option.value)}
      >
        {option.label}
      </button>
    ))}
  </span>
);

export const panelStyle = style;

export default Panel;
