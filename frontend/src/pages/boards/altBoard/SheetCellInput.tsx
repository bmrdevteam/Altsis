import type { KeyboardEvent } from "react";
import type { TAltFormField } from "types/altForm";

/**
 * 기록 표에서 칸을 고칠 때 항목 유형에 맞는 입력(#2613).
 * 예전에는 객관식·드롭다운·숫자·날짜·시간도 글자 칸이라 선택지에 없는 답이 저장되고 숫자가 글자로 저장됐다.
 */
const NUMBER_TYPES = new Set(["number", "rating", "scale", "counter"]);

/** 저장할 값: 숫자 칸은 수로(정렬이 크기로 되게), 빈 칸은 null. */
export const sheetCellSaveValue = (field: TAltFormField, text: string) => {
  if (!NUMBER_TYPES.has(field.type)) return text;
  if (text.trim() === "") return null;
  return Number.isFinite(Number(text)) ? Number(text) : text;
};

export const isNumberField = (field?: TAltFormField) => !!field && NUMBER_TYPES.has(field.type);

type Props = {
  field: TAltFormField;
  value: string;
  className?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
};

const SheetCellInput = ({ field, value, className, onChange, onBlur, onKeyDown }: Props) => {
  const options = (field.options || []).map(String);
  if ((field.type === "select" || field.type === "radio") && options.length) {
    return (
      <select className={className} value={options.includes(value) ? value : ""} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} onKeyDown={onKeyDown} autoFocus>
        <option value="" />
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  const type = field.type === "date" ? "date" : field.type === "time" ? "time" : NUMBER_TYPES.has(field.type) ? "number" : "text";
  return <input className={className} type={type} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} onKeyDown={onKeyDown} autoFocus />;
};

export default SheetCellInput;
