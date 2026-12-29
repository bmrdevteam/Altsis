import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TConditionRule } from "./book";
import style from "./sheetBook.module.scss";

const KINDS = ["greater", "less", "between", "equal", "contains", "duplicate", "top", "scale"] as const;
type TKind = (typeof KINDS)[number];

/** 바탕·글자의 짝과, 색 단계의 진한 쪽. 엑셀의 조건부 서식과 같은 색이다 */
const COLORS = [
  { name: "red", bg: "#ffc7ce", cl: "#9c0006", deep: "#f8696b" },
  { name: "yellow", bg: "#ffeb9c", cl: "#9c5700", deep: "#ffd666" },
  { name: "green", bg: "#c6efce", cl: "#006100", deep: "#63be7b" },
  { name: "blue", bg: "#dbeafe", cl: "#1e40af", deep: "#5b9bd5" },
] as const;

/** 적은 값으로 만든 규칙. 값이 모자라면 null */
export const ruleOf = (kind: TKind, first: string, second: string, { bg, cl, deep }: Pick<(typeof COLORS)[number], "bg" | "cl" | "deep">): TConditionRule | null => {
  const highlight = { type: "highlightCell" as const, style: { bg: { rgb: bg }, cl: { rgb: cl } } };
  const text = first.trim();
  const [a, b] = [first, second].map((value) => (value.trim() ? Number(value.replace(/,/g, "")) : NaN));
  switch (kind) {
    case "duplicate":
      return { ...highlight, subType: "duplicateValues" };
    case "scale":
      return {
        type: "colorScale",
        config: [
          { index: 0, color: "#ffffff", value: { type: "min" } },
          { index: 1, color: deep, value: { type: "max" } },
        ],
      };
    case "contains":
      return text ? { ...highlight, subType: "text", operator: "containsText", value: text } : null;
    case "equal":
      if (!text) return null;
      return Number.isNaN(a) ? { ...highlight, subType: "text", operator: "equal", value: text } : { ...highlight, subType: "number", operator: "equal", value: a };
    case "between":
      return Number.isNaN(a) || Number.isNaN(b) ? null : { ...highlight, subType: "number", operator: "between", value: [Math.min(a, b), Math.max(a, b)] };
    case "top":
      return a >= 1 ? { ...highlight, subType: "rank", value: Math.floor(a), isBottom: false, isPercent: false } : null;
    default:
      return Number.isNaN(a) ? null : { ...highlight, subType: "number", operator: kind === "greater" ? "greaterThan" : "lessThan", value: a };
  }
};

type Props = {
  onAdd: (rule: TConditionRule) => void;
  /** 고른 칸의 규칙만, 또는 이 시트의 규칙 모두 지운다 */
  onClear: (all: boolean) => void;
};

/** 고른 칸에 조건부 색을 거는 판 */
const ConditionForm = ({ onAdd, onClear }: Props) => {
  const { t } = useTranslation("editor");
  const [kind, setKind] = useState<TKind>("greater");
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [color, setColor] = useState(0);
  const rule = ruleOf(kind, first, second, COLORS[color]);
  const isWord = kind === "contains" || kind === "equal";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (rule) onAdd(rule);
  };
  const field = (label: string, value: string, onChange: (value: string) => void) => (
    <input aria-label={label} placeholder={label} value={value} inputMode={isWord ? "text" : "decimal"} onChange={(event) => onChange(event.target.value)} />
  );

  return (
    <form className={style.condition} onSubmit={submit}>
      <select aria-label={t("sheet.condition")} value={kind} onChange={(event) => setKind(event.target.value as TKind)}>
        {KINDS.map((one) => (
          <option key={one} value={one}>
            {t(`sheet.conditions.${one}`)}
          </option>
        ))}
      </select>
      {kind !== "duplicate" && kind !== "scale" && (
        <div className={style.conditionValues}>
          {field(t(kind === "top" ? "sheet.conditionCount" : "sheet.conditionValue"), first, setFirst)}
          {kind === "between" && field(t("sheet.conditionEnd"), second, setSecond)}
        </div>
      )}
      <div className={style.conditionColors} role="radiogroup" aria-label={t("sheet.conditionColor")}>
        {COLORS.map(({ name, bg, cl, deep }, at) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={at === color}
            aria-label={t(`sheet.colors.${name}`)}
            style={kind === "scale" ? { background: `linear-gradient(90deg, white, ${deep})`, color: cl } : { background: bg, color: cl }}
            onClick={() => setColor(at)}
          >
            {kind !== "scale" && "123"}
          </button>
        ))}
      </div>
      <button type="submit" className={style.conditionAdd} disabled={!rule}>
        {t("sheet.conditionAdd")}
      </button>
      <div className={style.conditionClear}>
        <button type="button" onClick={() => onClear(false)}>
          {t("sheet.conditionClear")}
        </button>
        <button type="button" onClick={() => onClear(true)}>
          {t("sheet.conditionClearAll")}
        </button>
      </div>
    </form>
  );
};

export default ConditionForm;
