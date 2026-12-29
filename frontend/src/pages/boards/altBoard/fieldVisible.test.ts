/** 활동 칸의 조건부 표시 */
import { isFieldVisible } from "./fieldVisible";

const when = (logic: "and" | "or", ...values: string[]) => ({
  displayCondition: { enabled: true, logic, conditions: values.map((value) => ({ fieldId: "kind", operator: "equals", value })) },
}) as any;

test("답에 맞는 칸만 보인다", () => {
  expect(isFieldVisible({}, {})).toBe(true);
  expect(isFieldVisible(when("or", "출장", "외출"), { kind: "외출" })).toBe(true);
  expect(isFieldVisible(when("or", "출장", "외출"), { kind: "연가" })).toBe(false);
  expect(isFieldVisible(when("or", "출장"), {})).toBe(false);
  expect(isFieldVisible(when("and", "출장", "외출"), { kind: "외출" })).toBe(false);
});
