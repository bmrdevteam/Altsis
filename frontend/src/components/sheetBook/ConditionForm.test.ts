import { ruleOf } from "./ConditionForm";

const COLOR = { bg: "#c6efce", cl: "#006100", deep: "#63be7b" };
const style = { bg: { rgb: COLOR.bg }, cl: { rgb: COLOR.cl } };

test("적은 값으로 규칙을 만든다", () => {
  expect(ruleOf("less", "-3.5", "", COLOR)).toMatchObject({ subType: "number", operator: "lessThan", value: -3.5, style });
  expect(ruleOf("between", "90", "70", COLOR)).toMatchObject({ operator: "between", value: [70, 90] });
  expect(ruleOf("equal", " 결석 ", "", COLOR)).toMatchObject({ subType: "text", operator: "equal", value: "결석" });
  expect(ruleOf("equal", "0", "", COLOR)).toMatchObject({ subType: "number", operator: "equal", value: 0 });
  expect(ruleOf("top", "3", "", COLOR)).toMatchObject({ subType: "rank", value: 3 });
  expect(ruleOf("duplicate", "", "", COLOR)).toMatchObject({ subType: "duplicateValues" });
  expect(ruleOf("scale", "", "", COLOR)).toMatchObject({ type: "colorScale", config: [{ color: "#ffffff" }, { color: COLOR.deep }] });
});

test.each([
  ["greater", "", ""],
  ["greater", "많이", ""],
  ["between", "1", ""],
  ["contains", " ", ""],
  ["top", "0", ""],
] as const)("값이 모자라면 만들지 않는다: %s %s", (kind, first, second) => {
  expect(ruleOf(kind, first, second, COLOR)).toBeNull();
});
