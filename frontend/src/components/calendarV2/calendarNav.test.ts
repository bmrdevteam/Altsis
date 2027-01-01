import { anchorDay, loadViewMode, periodStart, saveViewMode, shiftPeriod, weekOfMonth } from "./calendarNav";
import { DateItem } from "./dateItem";

const day = (text: string) => new DateItem({ text });
const today = day("2026-12-30"); // 수요일

describe("보기마다 보이는 기간", () => {
  it("한 주는 일요일부터, 한 달은 1일부터", () => {
    expect(periodStart(today, "day").text).toBe("2026-12-30");
    expect(periodStart(today, "week").text).toBe("2026-12-27");
    expect(periodStart(today, "month").text).toBe("2026-12-01");
  });

  it("앞뒤로 한 번씩 넘긴다(해를 넘겨도)", () => {
    expect(shiftPeriod(day("2026-12-01"), "month", 1).text).toBe("2027-01-01");
    expect(shiftPeriod(day("2026-12-27"), "week", 1).text).toBe("2027-01-03");
    expect(shiftPeriod(day("2027-01-01"), "day", -1).text).toBe("2026-12-31");
  });
});

describe("보기를 바꿀 때 보던 때를 지킨다", () => {
  const change = (focus: DateItem, from: "day" | "week" | "month", to: "day" | "week" | "month") =>
    periodStart(anchorDay(focus, from, today), to).text;

  it("4월을 보다가 주로 바꾸면 4월 첫 주, 다시 월로 바꾸면 4월", () => {
    const april = day("2027-04-01");
    expect(change(april, "month", "week")).toBe("2027-03-28");
    expect(change(anchorDay(april, "month", today), "week", "month")).toBe("2027-04-01");
  });

  it("보이는 기간에 오늘이 있으면 오늘을 지킨다", () => {
    expect(change(day("2026-12-01"), "month", "week")).toBe("2026-12-27");
    expect(change(day("2026-12-27"), "week", "day")).toBe("2026-12-30");
  });

  it("다른 해의 같은 달은 오늘로 보지 않는다", () => {
    expect(change(day("2027-12-01"), "month", "day")).toBe("2027-12-01");
  });
});

describe("고른 보기를 브라우저가 기억한다", () => {
  beforeEach(() => window.localStorage.clear());

  it("고른 적이 없거나 모르는 값이면 주", () => {
    expect(loadViewMode()).toBe("week");
    window.localStorage.setItem("calendarMode", "year");
    expect(loadViewMode()).toBe("week");
  });

  it("고른 보기로 다시 연다", () => {
    saveViewMode("month");
    expect(loadViewMode()).toBe("month");
  });
});

describe("주 보기 제목의 달과 주차", () => {
  it("달이 바뀌는 주는 오늘이 든 달로 적는다", () => {
    const start = day("2026-12-27");
    expect(weekOfMonth(start, day("2026-12-31"))).toEqual({ year: 2026, month: 12, week: 5 });
    expect(weekOfMonth(start, day("2027-01-01"))).toEqual({ year: 2027, month: 1, week: 1 });
  });

  it("오늘이 없는 주는 수요일이 든 달로 적는다", () => {
    const now = day("2027-01-01");
    expect(weekOfMonth(day("2027-01-03"), now)).toEqual({ year: 2027, month: 1, week: 2 });
    expect(weekOfMonth(day("2026-12-20"), now)).toEqual({ year: 2026, month: 12, week: 4 });
    expect(weekOfMonth(day("2027-02-28"), now)).toEqual({ year: 2027, month: 3, week: 1 });
  });
});
