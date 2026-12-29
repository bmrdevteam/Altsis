import { buildDupCounterKeys } from "../../src/services/altForms.js";

const id = (s) => ({ _id: { toString: () => s } });

describe("예약 자리 키 (#2624)", () => {
  test("예약 칸을 모두 비운 응답은 자리를 잡지 않는다", () => {
    expect(buildDupCounterKeys([id("d"), id("p")], () => "", null)).toEqual([]);
    expect(buildDupCounterKeys([id("d"), id("p")], () => [], null)).toEqual([]);
  });
  test("고른 값이 있으면 조합마다 키", () => {
    const values = { d: "2026-12-29", p: "1교시" };
    expect(buildDupCounterKeys([id("d"), id("p")], (k) => values[k], null)).toEqual([JSON.stringify({ d: "2026-12-29", p: "1교시" })]);
  });
});
