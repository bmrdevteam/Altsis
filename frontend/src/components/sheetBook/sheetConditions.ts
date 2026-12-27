/** 읽는 화면의 조건부 색. 고치는 화면은 시트 엔진이 그린다. 수식으로 적은 조건은 엔진 없이 셈할 수 없어 칠하지 않는다. */
import { cellValue, TBookCondition, TBookRange, TBookSheet, TBookValue, TCompare, TConditionRule, TConditionStyle } from "./book";
import { mixHex } from "./sheetTheme";

type TPaint = (row: number, column: number) => TConditionStyle | null;
type THighlight = Extract<TConditionRule, { type: "highlightCell" }>;
type TScale = Extract<TConditionRule, { type: "colorScale" }>;

const COMPARE: Record<TCompare, (value: number, a: number, b: number) => boolean> = {
  greaterThan: (value, a) => value > a,
  greaterThanOrEqual: (value, a) => value >= a,
  lessThan: (value, a) => value < a,
  lessThanOrEqual: (value, a) => value <= a,
  equal: (value, a) => value === a,
  notEqual: (value, a) => value !== a,
  between: (value, a, b) => value >= Math.min(a, b) && value <= Math.max(a, b),
  notBetween: (value, a, b) => value < Math.min(a, b) || value > Math.max(a, b),
};

const keyOf = (value: TBookValue) => String(value).toLowerCase();
const isEmpty = (value: TBookValue | null): value is null => value === null || value === "";

/** 이 규칙에 맞는 값인가를 셈하는 함수. values는 규칙이 걸린 칸의 값 모두 */
const matcher = (rule: THighlight, values: TBookValue[]): ((value: TBookValue | null) => boolean) => {
  const numbers = values.filter((value): value is number => typeof value === "number");
  switch (rule.subType) {
    case "number": {
      const [a, b] = Array.isArray(rule.value) ? rule.value : [rule.value, rule.value];
      return (value) => typeof value === "number" && COMPARE[rule.operator](value, a, b);
    }
    case "text": {
      const wanted = rule.value.toLowerCase();
      return (value) => {
        const text = isEmpty(value) ? "" : keyOf(value);
        if (rule.operator === "containsText") return text.includes(wanted);
        if (rule.operator === "notContainsText") return !text.includes(wanted);
        if (rule.operator === "beginsWith") return text.startsWith(wanted);
        if (rule.operator === "endsWith") return text.endsWith(wanted);
        return (text === wanted) === (rule.operator === "equal");
      };
    }
    case "duplicateValues":
    case "uniqueValues": {
      const counts = new Map<string, number>();
      values.forEach((value) => counts.set(keyOf(value), (counts.get(keyOf(value)) ?? 0) + 1));
      return (value) => !isEmpty(value) && (counts.get(keyOf(value))! > 1) === (rule.subType === "duplicateValues");
    }
    case "rank": {
      const sorted = numbers.sort((a, b) => (rule.isBottom ? a - b : b - a));
      const count = rule.isPercent ? Math.max(1, Math.floor((sorted.length * rule.value) / 100)) : rule.value;
      const edge = sorted[Math.min(count, sorted.length) - 1];
      return (value) => typeof value === "number" && (rule.isBottom ? value <= edge : value >= edge);
    }
    case "average": {
      const average = numbers.reduce((sum, value) => sum + value, 0) / (numbers.length || 1);
      return (value) => typeof value === "number" && COMPARE[rule.operator](value, average, average);
    }
    default:
      return () => false;
  }
};

const scaleColor = ({ config }: TScale, values: TBookValue[]): ((value: TBookValue | null) => string | null) => {
  const numbers = values.filter((value): value is number => typeof value === "number").sort((a, b) => a - b);
  if (!numbers.length) return () => null;
  const [low, high] = [numbers[0], numbers[numbers.length - 1]];
  const stops = config.map(({ color, value: { type, value = 0 } }) => {
    if (type === "min") return { at: low, color };
    if (type === "max") return { at: high, color };
    if (type === "num") return { at: value, color };
    if (type === "percent") return { at: low + ((high - low) * value) / 100, color };
    const place = ((numbers.length - 1) * value) / 100;
    const [under, over] = [numbers[Math.floor(place)], numbers[Math.ceil(place)]];
    return { at: under + (over - under) * (place % 1), color };
  });
  return (value) => {
    if (typeof value !== "number") return null;
    const next = stops.findIndex(({ at }) => value <= at);
    if (next === 0) return stops[0].color;
    if (next < 0) return stops[stops.length - 1].color;
    const [from, to] = [stops[next - 1], stops[next]];
    return mixHex(from.color, to.color, to.at === from.at ? 1 : (value - from.at) / (to.at - from.at));
  };
};

const isIn = (ranges: TBookRange[], row: number, column: number) =>
  ranges.some(({ startRow, endRow, startColumn, endColumn }) => row >= startRow && row <= endRow && column >= startColumn && column <= endColumn);

/** 칸마다 조건에 맞아 덧입을 모양. 조건이 없는 시트면 null */
export const conditionPaint = (sheet: Pick<TBookSheet, "cellData" | "conditions">): TPaint | null => {
  const conditions = (sheet.conditions ?? []).filter(({ rule }) => rule.type === "colorScale" || rule.subType !== "formula");
  if (!conditions.length) return null;
  const cells = Object.entries(sheet.cellData).flatMap(([r, line]) =>
    Object.entries(line ?? {}).map(([c, cell]) => ({ row: Number(r), column: Number(c), value: cellValue(cell) })),
  );
  const painters = conditions.map(({ ranges, rule, stopIfTrue }: TBookCondition) => {
    const values = cells.filter(({ row, column, value }) => !isEmpty(value) && isIn(ranges, row, column)).map(({ value }) => value as TBookValue);
    if (rule.type === "colorScale") {
      const color = scaleColor(rule, values);
      return { ranges, stopIfTrue: false, paint: (value: TBookValue | null): TConditionStyle | null => (color(value) ? { bg: { rgb: color(value) } } : null) };
    }
    const matches = matcher(rule, values);
    return { ranges, stopIfTrue, paint: (value: TBookValue | null) => (matches(value) ? rule.style : null) };
  });
  return (row, column) => {
    const value = cellValue(sheet.cellData[row]?.[column]);
    const layers: TConditionStyle[] = [];
    for (const { ranges, stopIfTrue, paint } of painters) {
      const style = isIn(ranges, row, column) ? paint(value) : null;
      if (!style) continue;
      layers.unshift(style);
      if (stopIfTrue) break;
    }
    // 앞의 규칙이 이긴다
    return layers.length ? Object.assign({}, ...layers) : null;
  };
};
