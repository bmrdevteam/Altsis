import { useTranslation } from "react-i18next";
import { countKey } from "i18n/countKey";
import { dayKeyLabel, isDayKey } from "./formDates";
import SeatBadge from "./SeatBadge";
import board from "./altBoard.module.scss";
import style from "./signup.module.scss";

/** 이보다 많으면 줄로 늘어놓지 않고 드롭다운으로 보인다. */
const MAX_ROWS = 12;

export type TSeatItem = { value: string; disabled: boolean; left?: number };

type Props = {
  fieldId: string;
  label: string;
  items: TSeatItem[];
  value: unknown;
  limit: number;
  hint: string;
  disabled: boolean;
  onChange: (value: string) => void;
};

/** 신청 방식에 묶인 문항의 보기. 고르기 전에 남은 자리와 마감이 보인다. */
const SignupChoice = ({ fieldId, label, items, value, limit, hint, disabled, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const hintId = hint ? `seat-hint-${fieldId}` : undefined;
  const picked = items.some((item) => item.value === String(value ?? "") && !item.disabled) ? String(value) : "";
  const shown = (text: string) => (isDayKey(text) ? dayKeyLabel(text) : text);
  const withSeat = ({ value: text, left }: TSeatItem) => {
    if (left === undefined || (left === 1 && limit === 1)) return shown(text);
    return `${shown(text)} (${left > 0 ? t(countKey("seat.left", left), { n: left }) : t("seat.full")})`;
  };

  return (
    <div role="group" aria-label={label} aria-describedby={hintId}>
      {items.length > MAX_ROWS ? (
        <select className={board.selectInput} value={picked} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t("renderer.input.select")}</option>
          {items.map((item) => (
            <option key={item.value} value={item.value} disabled={item.disabled}>
              {withSeat(item)}
            </option>
          ))}
        </select>
      ) : (
        items.map((item) => (
          <label key={item.value} className={`${board.choiceOption} ${item.disabled ? board.choiceOptionDisabled : ""} ${item.left === 0 ? style.rowFull : ""}`}>
            <input
              type="radio"
              name={`field-${fieldId}`}
              value={item.value}
              checked={picked === item.value}
              onChange={() => onChange(item.value)}
              onClick={() => picked === item.value && onChange("")} // 다시 누르면 고른 것을 푼다
              disabled={disabled || item.disabled}
            />
            <span className={style.rowText}>{shown(item.value)}</span>
            {item.left !== undefined && <SeatBadge left={item.left} limit={limit} />}
          </label>
        ))
      )}
      {hint ? (
        <div id={hintId} className={board.fieldHint}>
          {hint}
        </div>
      ) : null}
    </div>
  );
};

export default SignupChoice;
