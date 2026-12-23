import { counterLimitOf } from "../../src/services/formCounterFull.js";

test("가장 작은 카운터 정원을 쓴다(#2625)", () => {
  expect(counterLimitOf({ fields: [{ type: "counter", validation: { maxCount: 3 } }, { type: "counter", validation: { maxCount: 1 } }] })).toBe(1);
  expect(counterLimitOf({ fields: [{ type: "text" }] })).toBeNull();
});
