import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import dialog from "components/editorRibbon/dialog.module.scss";
import { dateOnlyKey } from "i18n/schoolTime";
import { rangeOfName, columnName, TBookValidation } from "./book";
import style from "./sheetBook.module.scss";

const KINDS = ["list", "cells", "number", "date", "length"] as const;
export type TKind = (typeof KINDS)[number];
export type TRule = Pick<TBookValidation, "type" | "operator" | "formula1" | "formula2">;
export type TFields = { kind: TKind; first: string; second: string };

/** 엑셀이 받는 목록의 글자 수. 쉼표까지 센다 */
const LONGEST = 255;
const DAY = 86400000;
/** 엑셀의 날수는 1899-12-30부터 센다 */
const DAY_ZERO = Date.UTC(1899, 11, 30);

const optionsOf = (text: string) => Array.from(new Set(text.split(/[\n,]/).map((one) => one.trim()).filter(Boolean)));
export const isTooLong = ({ kind, first }: TFields) => kind === "list" && optionsOf(first).join(",").length > LONGEST;

/** 「명단!A2:A30」 → 끌어도 밀리지 않는 주소. 주소가 아니면 null */
const addressOf = (text: string): string | null => {
  const [, sheet = "", cells] = /^=?(?:(.+)!)?([^!]+)$/.exec(text.trim()) ?? [];
  const range = cells && rangeOfName(cells);
  if (!range) return null;
  const name = sheet.replace(/^'|'$/g, "").replace(/''/g, "'");
  const cell = (row: number, column: number) => `$${columnName(column)}$${row + 1}`;
  return `=${name ? `'${name.replace(/'/g, "''")}'!` : ""}${cell(range.startRow, range.startColumn)}:${cell(range.endRow, range.endColumn)}`;
};
const daysOf = (date: string) => (/^\d{4}-\d\d-\d\d$/.test(date) ? String((Date.parse(date) - DAY_ZERO) / DAY) : "");
const dateOf = (days: string | undefined) => (days && Number.isFinite(Number(days)) ? dateOnlyKey(DAY_ZERO + Math.floor(Number(days)) * DAY) : "");
const numberOf = (text: string) => (text.trim() && Number.isFinite(Number(text.replace(/,/g, ""))) ? String(Number(text.replace(/,/g, ""))) : "");

/** 적은 것으로 만든 제한. 모자라면 null */
export const ruleOf = (fields: TFields): TRule | null => {
  const { kind, first, second } = fields;
  if (kind === "list") {
    const options = optionsOf(first);
    return options.length && !isTooLong(fields) ? { type: "list", formula1: options.join(",") } : null;
  }
  if (kind === "cells") {
    const formula1 = addressOf(first);
    return formula1 ? { type: "list", formula1 } : null;
  }
  const type = kind === "number" ? "decimal" : kind === "date" ? "date" : "textLength";
  const [from, to] = [first, second].map(kind === "date" ? daysOf : numberOf);
  if (from && to) {
    const [formula1, formula2] = Number(from) <= Number(to) ? [from, to] : [to, from];
    return { type, operator: "between", formula1, formula2 };
  }
  if (from) return { type, operator: "greaterThanOrEqual", formula1: from };
  return to ? { type, operator: "lessThanOrEqual", formula1: to } : null;
};

/** 걸려 있는 제한을 적는 칸으로. 이 판이 만들지 않는 모양이면 빈 목록부터 */
export const fieldsOf = (rule: TRule | null): TFields => {
  const { type, operator, formula1 = "", formula2 = "" } = rule ?? {};
  if (type === "list") {
    if (!formula1.startsWith("=")) return { kind: "list", first: formula1.split(",").join("\n"), second: "" };
    return { kind: "cells", first: formula1.slice(1).replace(/\$/g, "").replace(/^'([^']+)'!/, "$1!"), second: "" };
  }
  const kind = type === "decimal" || type === "whole" ? "number" : type === "date" ? "date" : type === "textLength" ? "length" : null;
  const shown = (value: string) => (kind === "date" ? dateOf(value) : value);
  if (kind && ![formula1, formula2].some((one) => one.startsWith("="))) {
    if (operator === "between") return { kind, first: shown(formula1), second: shown(formula2) };
    if (operator === "greaterThanOrEqual") return { kind, first: shown(formula1), second: "" };
    if (operator === "lessThanOrEqual") return { kind, first: "", second: shown(formula1) };
  }
  return { kind: "list", first: "", second: "" };
};

type Props = { rule: TBookValidation | null; onPick: (rule: TRule | null) => void };

/** 고른 칸에 적을 수 있는 것을 정하는 판 */
const ValidationForm = ({ rule, onPick }: Props) => {
  const { t } = useTranslation("editor");
  const [fields, setFields] = useState(() => fieldsOf(rule));
  const { kind, first, second } = fields;
  const next = ruleOf(fields);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (next) onPick(next);
  };
  const edge = (label: string, value: string, write: (value: string) => void) => (
    <input type={kind === "date" ? "date" : "text"} inputMode={kind === "date" ? undefined : "decimal"} aria-label={label} placeholder={label} value={value} onChange={(event) => write(event.target.value)} />
  );
  return (
    <form className={dialog.form} onSubmit={submit}>
      <select aria-label={t("sheet.validation")} value={kind} onChange={(event) => setFields({ kind: event.target.value as TKind, first: "", second: "" })}>
        {KINDS.map((one) => (
          <option key={one} value={one}>
            {t(`sheet.validations.${one}`)}
          </option>
        ))}
      </select>
      {kind === "list" && (
        <textarea rows={5} aria-label={t("sheet.validations.list")} placeholder={t("sheet.validationList")} value={first} onChange={(event) => setFields({ ...fields, first: event.target.value })} />
      )}
      {kind === "cells" && (
        <input aria-label={t("sheet.validations.cells")} placeholder={t("sheet.validationCells")} value={first} onChange={(event) => setFields({ ...fields, first: event.target.value })} />
      )}
      {kind !== "list" && kind !== "cells" && (
        <div className={style.conditionValues}>
          {edge(t("sheet.validationFrom"), first, (value) => setFields({ ...fields, first: value }))}
          {edge(t("sheet.validationTo"), second, (value) => setFields({ ...fields, second: value }))}
        </div>
      )}
      {isTooLong(fields) && (
        <p className={style.formError} role="alert">
          {t("sheet.validationLong")}
        </p>
      )}
      <div className={dialog.actions}>
        {rule && (
          <button type="button" onClick={() => onPick(null)}>
            {t("sheet.validationClear")}
          </button>
        )}
        <button type="submit" data-main disabled={!next}>
          {t("c.apply")}
        </button>
      </div>
    </form>
  );
};

export default ValidationForm;
