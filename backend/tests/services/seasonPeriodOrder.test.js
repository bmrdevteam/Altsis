import { periodBackwards } from "../../src/services/seasonLifecycle.js";

test("끝이 시작보다 앞선 학기 기간을 가린다(#2567)", () => {
  expect(periodBackwards({ start: "2031-03-02", end: "2030-01-01" })).toBe(true);
  expect(periodBackwards({ start: "2026-03-02", end: "2026-07-20" })).toBe(false);
  expect(periodBackwards({ start: "2026-03-02", end: "2026-03-02" })).toBe(false);
  expect(periodBackwards({ start: "2026-03-02" })).toBe(false);
  expect(periodBackwards(undefined)).toBe(false);
});
