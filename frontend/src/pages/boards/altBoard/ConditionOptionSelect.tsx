import { CSSProperties } from "react";

/**
 * 표시 조건의 값: 고르는 문항이면 그 문항 보기에서 고른다(#2676).
 * 손으로 쓰면 보기 글과 이어지지 않아, 보기 글을 고치면 조건이 끊기고 숨은 문항의 답이 지워졌다.
 * 지금 값이 보기에 없으면(옛 글) 그 값도 남겨 보여 준다.
 */
const ConditionOptionSelect = ({ options, value, onChange, className, style, pick }: { options: string[]; value: unknown; onChange: (value: string) => void; className?: string; style?: CSSProperties; pick: string }) => {
  const current = value == null ? "" : String(value);
  const list = current && !options.includes(current) ? [...options, current] : options;
  return (
    <select aria-label={pick} className={className} style={style} value={current} onChange={(e) => onChange(e.target.value)}>
      <option value="">{pick}</option>
      {list.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
};

export default ConditionOptionSelect;
