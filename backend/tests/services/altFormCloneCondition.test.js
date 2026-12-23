import { remapDisplayCondition } from "../../src/services/altFormClone.js";

test("복제본의 조건부 표시는 새 칸 id를 가리킨다(#2582)", () => {
  const ids = new Map([["a", "A2"], ["b", "B2"]]);
  const cond = { enabled: true, logic: "and", conditions: [{ fieldId: "a", operator: "equals", value: "예" }, { fieldId: "_system_day", operator: "equals", value: "월" }] };
  expect(remapDisplayCondition(cond, ids)).toEqual({ enabled: true, logic: "and", conditions: [{ fieldId: "A2", operator: "equals", value: "예" }, { fieldId: "_system_day", operator: "equals", value: "월" }] });
  expect(remapDisplayCondition(undefined, ids)).toBeUndefined();
});
