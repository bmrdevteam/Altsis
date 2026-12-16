import { weekendDaysOf } from "../lib/eventRepeat.js";

// 저장할 회차로 주말 짚기(2026-12-12 반복 일정 측정). 쓰기 카드는 이 값을 core/weekendFacts.js에 넘긴다.
describe("저장할 회차의 주말", () => {
  test("매주 월요일 반복은 끝나는 날이 일요일이어도 주말 회차가 없고, 매일 반복은 주말 회차를 짚는다", () => {
    const weekly = { type: "weekly", days: [1], endDate: new Date("2027-01-31T00:00:00Z") };
    expect(weekendDaysOf({ start: new Date("2026-12-14T07:00:00Z"), recurrence: weekly })).toEqual([]);
    const daily = weekendDaysOf({ start: new Date("2026-12-14T07:00:00Z"), recurrence: { type: "daily", endDate: new Date("2026-12-21T00:00:00Z") } });
    expect(daily.map((d) => d.label)).toEqual(["12월 19일(토)", "12월 20일(일)"]);
    expect(weekendDaysOf({})).toEqual([]);
  });
});
