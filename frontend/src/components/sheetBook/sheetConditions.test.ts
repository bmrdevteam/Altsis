import { bookOfTables, TBookCondition, TConditionRule } from "./book";
import { conditionPaint } from "./sheetConditions";

const STYLE = { bg: { rgb: "#ffc7ce" } };
const highlight = { type: "highlightCell" as const, style: STYLE };
const COLUMN = { startRow: 0, endRow: 9, startColumn: 0, endColumn: 0 };
const on = (rule: TConditionRule, stopIfTrue = false): TBookCondition => ({ cfId: "c", ranges: [COLUMN], stopIfTrue, rule });

const sheetOf = (values: string[], conditions: TBookCondition[]) => ({ ...bookOfTables([{ name: "표", rows: values.map((value) => [value]) }], "시트1").sheets.s1, conditions });
/** 칠해진 줄들 */
const painted = (values: string[], rule: TConditionRule) => {
  const paint = conditionPaint(sheetOf(values, [on(rule)]))!;
  return values.map((_, r) => r).filter((r) => paint(r, 0));
};

test.each<[string, TConditionRule, number[]]>([
  ["보다 큰 값", { ...highlight, subType: "number", operator: "greaterThan", value: 80 }, [2, 3]],
  ["두 값 사이", { ...highlight, subType: "number", operator: "between", value: [40, 80] }, [0, 1]],
  ["글자가 든 칸", { ...highlight, subType: "text", operator: "containsText", value: "결" }, [4]],
  ["겹치는 값", { ...highlight, subType: "duplicateValues" }, [2, 3]],
  ["큰 값부터 하나(같은 값은 함께)", { ...highlight, subType: "rank", value: 1, isBottom: false, isPercent: false }, [2, 3]],
  ["평균보다 작은 값", { ...highlight, subType: "average", operator: "lessThan" }, [0]],
])("%s", (_, rule, rows) => {
  expect(painted(["40", "80", "95", "95", "결석", ""], rule)).toEqual(rows);
});

test("색 단계는 값에 따라 두 색 사이를 칠하고, 글에는 칠하지 않는다", () => {
  const scale: TConditionRule = { type: "colorScale", config: [{ index: 0, color: "#ffffff", value: { type: "min" } }, { index: 1, color: "#000000", value: { type: "max" } }] };
  const paint = conditionPaint(sheetOf(["0", "50", "100", "글"], [on(scale)]))!;
  expect(paint(0, 0)?.bg?.rgb).toBe("#ffffff");
  expect(paint(1, 0)?.bg?.rgb).toMatch(/^#(7f7f7f|808080)$/);
  expect(paint(2, 0)?.bg?.rgb).toBe("#000000");
  expect(paint(3, 0)).toBeNull();
});

test("여럿에 맞으면 앞의 규칙이 이기고, 멈춤이면 뒤의 것을 보지 않는다", () => {
  const first: TConditionRule = { ...highlight, subType: "number", operator: "greaterThan", value: 1 };
  const second: TConditionRule = { type: "highlightCell", subType: "number", operator: "greaterThan", value: 1, style: { bl: 1, bg: { rgb: "#000000" } } };
  expect(conditionPaint(sheetOf(["5"], [on(first), on(second)]))!(0, 0)).toEqual({ ...STYLE, bl: 1 });
  expect(conditionPaint(sheetOf(["5"], [on(first, true), on(second)]))!(0, 0)).toEqual(STYLE);
});

test("수식으로 적은 조건만 있으면 칠하지 않는다", () => {
  expect(conditionPaint(sheetOf(["5"], [on({ ...highlight, subType: "formula", value: "=A1>1" })]))).toBeNull();
});
