/**
 * xlsx의 필터(autoFilter)와 조건부 서식(conditionalFormatting)을 시트 문서의 것과 서로 옮긴다.
 * 옮기지 못하는 것은 lost로 알린다(xlsxLost.ts가 세어 고치기 전에 보인다).
 */
import { columnName, rangeName, rangeOfName, TBookCondition, TBookFilter, TBookFilterColumn, TBookRange, TCompare, TConditionRule, TConditionStyle } from "./book";
import { standsAlone } from "./formula";
import { colorOf, colorXml } from "./xlsxStyles";
import { child, childrenOf, TXmlNode, xmlText } from "./xml";

/* ── 필터 ── */

const OPERATORS = ["equal", "notEqual", "greaterThan", "greaterThanOrEqual", "lessThan", "lessThanOrEqual"];

// 엑셀의 colId는 거르는 칸의 첫 열에서 센 번호이고, 엔진의 것은 시트의 열 번호다
const readFilterColumn = (node: TXmlNode, start: number): TBookFilterColumn | null => {
  const colId = start + Number(node.attrs.colId);
  const [kind] = node.children;
  if (kind?.name === "filters" && kind.children.every(({ name }) => name === "filter")) {
    const filters = kind.children.map(({ attrs }) => attrs.val ?? "");
    return { colId, filters: { ...(["1", "true"].includes(kind.attrs.blank) && { blank: true as const }), ...(filters.length && { filters }) } };
  }
  const own = childrenOf(kind, "customFilter");
  if (kind?.name === "customFilters" && own.length && own.length <= 2 && own.every(({ attrs }) => OPERATORS.includes(attrs.operator ?? "equal"))) {
    const customFilters = own.map(({ attrs: { val = "", operator } }) => ({
      val: val !== "" && Number.isFinite(Number(val)) ? Number(val) : val,
      ...(operator && operator !== "equal" && { operator }),
    }));
    return { colId, customFilters: { ...(["1", "true"].includes(kind.attrs.and) && { and: 1 as const }), customFilters } };
  }
  return null;
};

/** @param hidden 파일에서 숨겨진 줄들 */
export const readFilter = (node: TXmlNode | undefined, hidden: number[]): { filter: TBookFilter | null; lost: boolean } => {
  const ref = node && rangeOfName(node.attrs.ref ?? "");
  if (!ref) return { filter: null, lost: !!node };
  const criteria = childrenOf(node, "filterColumn").filter(({ children }) => children.length);
  const columns = criteria.map((one) => readFilterColumn(one, ref.startColumn));
  // 하나라도 모르는 조건이면 어느 줄이 왜 숨었는지 알 수 없다. 줄은 숨긴 채로 두고 조건만 비운다.
  if (columns.includes(null)) return { filter: { ref }, lost: true };
  const out = hidden.filter((row) => row > ref.startRow && row <= ref.endRow);
  return { filter: { ref, ...(columns.length && { filterColumns: columns as TBookFilterColumn[], cachedFilteredOut: out }) }, lost: false };
};

export const filterXml = ({ ref, filterColumns = [] }: TBookFilter): string => {
  const columns = filterColumns.map(({ colId: column, filters, customFilters }) => {
    const colId = column - ref.startColumn;
    if (filters) {
      const values = (filters.filters ?? []).map((value) => `<filter val="${xmlText(value)}"/>`).join("");
      return `<filterColumn colId="${colId}"><filters${filters.blank ? ' blank="1"' : ""}>${values}</filters></filterColumn>`;
    }
    if (!customFilters) return "";
    const own = customFilters.customFilters.map(({ val, operator }) => `<customFilter${operator ? ` operator="${operator}"` : ""} val="${xmlText(String(val))}"/>`).join("");
    return `<filterColumn colId="${colId}"><customFilters${customFilters.and ? ' and="1"' : ""}>${own}</customFilters></filterColumn>`;
  });
  return `<autoFilter ref="${rangeName(ref)}">${columns.join("")}</autoFilter>`;
};

/* ── 조건부 서식 ── */

const COMPARES: TCompare[] = ["greaterThan", "greaterThanOrEqual", "lessThan", "lessThanOrEqual", "equal", "notEqual", "between", "notBetween"];
const TEXT_KINDS = { containsText: "containsText", notContainsText: "notContainsText", beginsWith: "beginsWith", endsWith: "endsWith" } as const;
const SCALE_KINDS = ["min", "max", "num", "percent", "percentile"] as const;
type TExtraStyle = { style: TConditionStyle; partial: boolean };

const literal = (formula: string): number | string | null => {
  const text = formula.trim();
  if (/^"(?:[^"]|"")*"$/.test(text)) return text.slice(1, -1).replace(/""/g, '"');
  return text !== "" && Number.isFinite(Number(text)) ? Number(text) : null;
};
const yes = (value: string | undefined, fallback = false) => (value === undefined ? fallback : ["1", "true"].includes(value));

const readRule = (node: TXmlNode, style: TConditionStyle, theme: string[], names: Set<string>): TConditionRule | null => {
  const { type, operator, text, rank, percent, bottom, aboveAverage, equalAverage, stdDev } = node.attrs;
  const formulas = childrenOf(node, "formula").map((one) => one.text);
  const highlight = { type: "highlightCell" as const, style };
  if (type === "cellIs") {
    const values = formulas.map(literal);
    if (!COMPARES.includes(operator as TCompare) || values.includes(null) || !values.length) return null;
    const [first, second] = values as (number | string)[];
    if (typeof first === "string") {
      return operator === "equal" || operator === "notEqual" ? { ...highlight, subType: "text", operator, value: first } : null;
    }
    if (!/etween$/.test(operator)) return { ...highlight, subType: "number", operator: operator as TCompare, value: first };
    return typeof second === "number" ? { ...highlight, subType: "number", operator: operator as TCompare, value: [first, second] } : null;
  }
  if (type in TEXT_KINDS && text) return { ...highlight, subType: "text", operator: TEXT_KINDS[type as keyof typeof TEXT_KINDS], value: text };
  if (type === "duplicateValues" || type === "uniqueValues") return { ...highlight, subType: type };
  if (type === "top10" && Number(rank) > 0) return { ...highlight, subType: "rank", value: Number(rank), isBottom: yes(bottom), isPercent: yes(percent) };
  if (type === "aboveAverage" && !stdDev) {
    return { ...highlight, subType: "average", operator: `${yes(aboveAverage, true) ? "greaterThan" : "lessThan"}${yes(equalAverage) ? "OrEqual" : ""}` as "greaterThan" };
  }
  if (type === "expression" && formulas[0] && standsAlone(formulas[0], names)) return { ...highlight, subType: "formula", value: `=${formulas[0]}` };
  if (type !== "colorScale") return null;
  const scale = child(node, "colorScale");
  const [stops, colors] = [childrenOf(scale, "cfvo"), childrenOf(scale, "color").map((one) => colorOf(one, theme)?.rgb)];
  if (stops.length < 2 || stops.length !== colors.length || colors.some((color) => !color)) return null;
  const config = stops.map(({ attrs }, index) => {
    const kind = SCALE_KINDS.find((one) => one === attrs.type);
    const value = Number(attrs.val);
    if (!kind || (kind !== "min" && kind !== "max" && !Number.isFinite(value))) return null;
    return { index, color: colors[index] as string, value: { type: kind, ...(kind !== "min" && kind !== "max" && { value }) } };
  });
  return config.includes(null) ? null : { type: "colorScale", config: config as Extract<TConditionRule, { type: "colorScale" }>["config"] };
};

export type TRuleContext = { theme: string[]; extras: TExtraStyle[]; names: Set<string> };

/** 시트 하나의 조건부 서식. lost는 옮기지 못하는 규칙의 수 */
export const readConditions = (root: TXmlNode | undefined, { theme, extras, names }: TRuleContext): { conditions: TBookCondition[]; lost: number } => {
  let lost = 0;
  const found: (TBookCondition & { priority: number })[] = [];
  for (const block of childrenOf(root, "conditionalFormatting")) {
    const ranges = (block.attrs.sqref ?? "").split(/\s+/).filter(Boolean).map(rangeOfName);
    for (const node of childrenOf(block, "cfRule")) {
      const extra = extras[Number(node.attrs.dxfId)];
      const rule = ranges.length && !ranges.includes(null) ? readRule(node, extra?.style ?? {}, theme, names) : null;
      if (!rule || extra?.partial) lost += 1;
      if (rule) {
        found.push({ cfId: `c${found.length + 1}`, ranges: ranges as TBookRange[], stopIfTrue: yes(node.attrs.stopIfTrue), rule, priority: Number(node.attrs.priority) || 0 });
      }
    }
  }
  return { conditions: found.sort((a, b) => a.priority - b.priority).map(({ priority, ...condition }) => condition), lost };
};

const quoted = (text: string) => `"${text.replace(/"/g, '""')}"`;
const formulaXml = (...formulas: (string | number)[]) => formulas.map((formula) => `<formula>${xmlText(String(formula))}</formula>`).join("");

/** 규칙의 종류·속성과 속내. corner는 범위의 첫 칸(수식이 그 칸을 기준으로 적힌다) */
const ruleParts = (rule: TConditionRule, corner: string): [attributes: string, inside: string] => {
  if (rule.type === "colorScale") {
    const stops = rule.config.map(({ value }) => `<cfvo type="${value.type}"${value.value === undefined ? "" : ` val="${value.value}"`}/>`);
    return ['type="colorScale"', `<colorScale>${stops.join("")}${rule.config.map(({ color }) => colorXml("color", { rgb: color })).join("")}</colorScale>`];
  }
  switch (rule.subType) {
    case "number":
      return [`type="cellIs" operator="${rule.operator}"`, formulaXml(...(Array.isArray(rule.value) ? rule.value : [rule.value]))];
    case "text": {
      const text = quoted(rule.value);
      const attributes = `type="${rule.operator}" operator="${rule.operator === "notContainsText" ? "notContains" : rule.operator}" text="${xmlText(rule.value)}"`;
      switch (rule.operator) {
        case "containsText":
          return [attributes, formulaXml(`NOT(ISERROR(SEARCH(${text},${corner})))`)];
        case "notContainsText":
          return [attributes, formulaXml(`ISERROR(SEARCH(${text},${corner}))`)];
        case "beginsWith":
          return [attributes, formulaXml(`LEFT(${corner},LEN(${text}))=${text}`)];
        case "endsWith":
          return [attributes, formulaXml(`RIGHT(${corner},LEN(${text}))=${text}`)];
        default:
          return [`type="cellIs" operator="${rule.operator}"`, formulaXml(text)];
      }
    }
    case "rank":
      return [`type="top10" rank="${rule.value}"${rule.isPercent ? ' percent="1"' : ""}${rule.isBottom ? ' bottom="1"' : ""}`, ""];
    case "average":
      return [`type="aboveAverage"${/^less/.test(rule.operator) ? ' aboveAverage="0"' : ""}${/Equal$/.test(rule.operator) ? ' equalAverage="1"' : ""}`, ""];
    case "formula":
      return ['type="expression"', formulaXml(rule.value.replace(/^=/, ""))];
    default:
      return [`type="${rule.subType}"`, ""];
  }
};

export const conditionsXml = (conditions: TBookCondition[], extraId: (style: TConditionStyle) => number): string =>
  conditions
    .map(({ ranges, rule, stopIfTrue }, at) => {
      const [attributes, inside] = ruleParts(rule, `${columnName(ranges[0].startColumn)}${ranges[0].startRow + 1}`);
      const dxf = rule.type === "highlightCell" ? ` dxfId="${extraId(rule.style)}"` : "";
      return (
        `<conditionalFormatting sqref="${ranges.map(rangeName).join(" ")}"><cfRule ${attributes}${dxf} priority="${at + 1}"${stopIfTrue ? ' stopIfTrue="1"' : ""}>` +
        `${inside}</cfRule></conditionalFormatting>`
      );
    })
    .join("");
