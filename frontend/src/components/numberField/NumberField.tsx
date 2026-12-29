import { useState } from "react";
import { isNumberDraft, numberToText, textToNumber } from "./numberText";

type Props = {
  value: unknown;
  onChange: (value: number | "") => void;
  onBlur?: () => void;
  ariaLabel?: string;
};

/**
 * 표 안의 숫자 칸. 쓰는 동안에는 쓴 글을 그대로 두고 값만 숫자로 넘긴다.
 * 값을 곧바로 숫자로 바꿔 다시 그리면 지운 칸이 0으로 돌아오고, 소수점을 찍을 수 없다.
 */
const NumberField = ({ value, onChange, onBlur, ariaLabel }: Props) => {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={ariaLabel}
      value={draft ?? numberToText(value)}
      onChange={(e) => {
        const text = e.target.value.trim();
        if (!isNumberDraft(text)) return;
        setDraft(text);
        onChange(textToNumber(text));
      }}
      onBlur={() => {
        setDraft(null);
        onBlur?.();
      }}
    />
  );
};

export default NumberField;
