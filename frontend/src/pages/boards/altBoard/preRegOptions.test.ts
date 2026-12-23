import { preRegOptionsFor } from "./preRegOptions";

const combos = [
  { values: { d: "2026-12-28", p: "1교시" }, availableCount: 1 },
  { values: { d: "2026-12-28", p: "2교시" }, availableCount: 1 },
  { values: { d: "2026-12-29", p: "1교시" }, availableCount: 0 },
  { values: { d: "2026-12-29", p: "2교시" }, availableCount: 1 },
];

test("고른 날짜에 남은 교시만 고를 수 있다(#2624)", () => {
  expect(preRegOptionsFor("p", combos, { d: "2026-12-29" })).toEqual(["2교시"]);
  expect(preRegOptionsFor("p", combos, { d: "2026-12-31" })).toEqual([]);
  expect(preRegOptionsFor("p", combos, {})).toEqual(["1교시", "2교시"]);
});

test("복수 날짜는 고른 날짜마다 자리가 있는 교시만(#2662)", () => {
  const combos = [
    { values: { d: "2026-12-29", p: "1교시" }, availableCount: 1 },
    { values: { d: "2026-12-29", p: "2교시" }, availableCount: 1 },
    { values: { d: "2026-12-30", p: "2교시" }, availableCount: 1 },
  ];
  expect(preRegOptionsFor("p", combos, { d: ["2026-12-29", "2026-12-30"] })).toEqual(["2교시"]);
  expect(preRegOptionsFor("p", combos, { d: ["2026-12-30", "2026-12-31"] })).toEqual([]);
  expect(preRegOptionsFor("p", combos, { d: ["2026-12-29"] })).toEqual(["1교시", "2교시"]);
});
