import { preRegOptionsFor, seatChoicesFor, withMySlot } from "./preRegOptions";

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

test("내가 잡은 자리의 값도 고를 수 있다(#2684)", () => {
  
  const combos = [{ values: { d: "30", p: "2교시" }, availableCount: 1 }];
  const mine = { d: "30", p: "1교시" };
  expect(preRegOptionsFor("p", withMySlot(combos, ["d", "p"], mine), { d: "30" })).toEqual(["2교시", "1교시"]);
  expect(withMySlot(combos, ["d", "p"], null)).toBe(combos);
});

describe("정한 자리의 값과 남은 자리", () => {
  const ids = ["d", "p"];
  test("마감된 값도 남은 수 0으로 보인다", () => {
    expect(seatChoicesFor("p", ids, combos, { d: "2026-12-29" })).toEqual([{ value: "1교시", left: 0 }, { value: "2교시", left: 1 }]);
  });
  test("앞 문항은 뒤 문항의 답에 줄지 않는다", () => {
    expect(seatChoicesFor("d", ids, combos, { p: "1교시" })).toEqual([{ value: "2026-12-28", left: 2 }, { value: "2026-12-29", left: 1 }]);
  });
  test("그 날짜에 만들지 않은 값은 없고, 여러 날짜면 적게 남은 쪽을 따른다", () => {
    const more = [...combos, { values: { d: "2026-12-30", p: "2교시" }, availableCount: 5 }];
    expect(seatChoicesFor("p", ids, more, { d: "2026-12-30" })).toEqual([{ value: "2교시", left: 5 }]);
    expect(seatChoicesFor("p", ids, more, { d: ["2026-12-30", "2026-12-29"] })).toEqual([{ value: "2교시", left: 1 }]);
  });
  test("자리가 하나도 없으면 빈 목록이다", () => {
    expect(seatChoicesFor("d", ids, [], {})).toEqual([]);
  });
});
