import { useEffect, useRef, useState } from "react";
import { intlLocale } from "i18n/format";
import style from "./altBoard.module.scss";

/**
 * 날짜 칸(#2623). 키보드로 치는 도중의 값(일을 한 글자 친 8월 2일, 연도를 한 글자 친 서기 2년)으로
 * 검사하거나 목록에 넣지 않는다. 키보드로 쳤으면 칸을 떠나거나 Enter를 누를 때 한 번 정하고,
 * 달력에서 고르면 바로 정한다. 출석부 날짜(#2556)와 같은 원인이라 칸 하나로 모았다.
 */
type Props = {
  value: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  className?: string;
  /** 정한 뒤 칸을 비운다(여러 날짜 고르기) */
  clearOnCommit?: boolean;
  onCommit: (dateStr: string) => void;
  onFocusChange?: (focused: boolean) => void;
};

export const CommitDateInput = ({ value, min, max, disabled, className, clearOnCommit, onCommit, onFocusChange }: Props) => {
  const [draft, setDraft] = useState(value);
  const typingRef = useRef(false);
  useEffect(() => setDraft(value), [value]);
  const commit = (next: string) => {
    typingRef.current = false;
    if (clearOnCommit) setDraft("");
    if (next !== value) onCommit(next);
  };
  return (
    <input
      className={className ?? style.textInput}
      type="date"
      value={draft}
      min={min}
      max={max}
      disabled={disabled}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); commit(draft); }
        else if (e.key !== "Tab") typingRef.current = true;
      }}
      onChange={(e) => (typingRef.current ? setDraft(e.target.value) : commit(e.target.value))}
      onFocus={() => onFocusChange?.(true)}
      onBlur={() => { onFocusChange?.(false); if (typingRef.current) commit(draft); }}
    />
  );
};

/** 값이 있으면 요일까지 읽기 쉬운 글로 덮어 보이는 날짜 칸 */
export const DateInputWithOverlay = ({ value, min, max, disabled, onChange }: { value: string; min?: string; max?: string; disabled?: boolean; onChange: (dateStr: string) => void }) => {
  const [focused, setFocused] = useState(false);
  const showOverlay = Boolean(value) && !focused;
  const formattedDate = value
    ? new Date(value + "T00:00:00").toLocaleDateString(intlLocale(), { year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })
    : "";
  return (
    <div style={{ position: "relative" }}>
      <CommitDateInput
        className={`${style.textInput}${showOverlay ? ` ${style.dateInputFilled}` : ""}`}
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onCommit={onChange}
        onFocusChange={setFocused}
      />
      {showOverlay && (
        <span style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none", fontSize: "14px", color: "var(--text-color-1)" }}>
          {formattedDate}
        </span>
      )}
    </div>
  );
};

/** 시작·끝 밖의 날짜면 알릴 사전 키와 날짜 */
export const dateRangeError = (dateStr: string, min?: string, max?: string) =>
  min && dateStr < min ? { key: "renderer.error.minDate" as const, date: min } : max && dateStr > max ? { key: "renderer.error.maxDate" as const, date: max } : null;
