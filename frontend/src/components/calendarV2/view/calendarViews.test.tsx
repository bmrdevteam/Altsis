/** 월 보기의 앞뒤 달 칸과 시간 축의 말 */
import { fireEvent, render, screen } from "@testing-library/react";
import { Calendar, DateItem } from "components/calendarV2/calendarData";
import i18n from "i18n";
import MonthlyView from "./MonthlyViewer/Index";
import WeeklyView, { hourLabel } from "./WeeklyViewer/Index";
import { hoursIntoDay, todayKey } from "components/calendarV2/calendarTime";

test("앞뒤 달 칸의 하루짜리 일정도 보이고 눌러 연다", () => {
  const calendar = new Calendar({ startDate: "2026-12-01", endDate: "2027-02-28" });
  const event = (day: string) => ({ _id: day, title: day, start: `${day}T00:00:00Z`, end: `${day}T00:00:00Z`, isAllDay: true, scope: "personal" });
  calendar.addCustomEvents(["2026-12-30", "2027-01-05", "2027-02-02"].map(event), "personalCalendar");
  const month = new DateItem({ fields: { yyyy: 2027, mm: 1, dd: 1 } });
  const onClickEvent = jest.fn();
  render(<MonthlyView year={2027} month={1} eventMap={calendar.getFullMonthlyEventMap(month)} onClickEvent={onClickEvent} />);
  expect(screen.getByText("2027-01-05").closest("[data-value]")).toHaveClass("current");
  expect(screen.getByText("2026-12-30").closest("[data-value]")).not.toHaveClass("current");
  fireEvent.click(screen.getByText("2027-02-02"));
  expect(onClickEvent).toHaveBeenCalledWith(expect.objectContaining({ eventId: "2027-02-02" }));
});

test("일정 칸과 날짜는 키보드로도 누른다", () => {
  const calendar = new Calendar({ startDate: "2026-12-01", endDate: "2027-02-28" });
  const event = { _id: "e1", title: "회의", start: "2027-01-05T00:00:00Z", end: "2027-01-05T00:00:00Z", isAllDay: true, scope: "personal" };
  const trip = { ...event, _id: "e2", title: "여행", end: "2027-01-07T00:00:00Z" };
  calendar.addCustomEvents([event, trip], "personalCalendar");
  const month = new DateItem({ fields: { yyyy: 2027, mm: 1, dd: 1 } });
  const onClickEvent = jest.fn();
  const onClickCreate = jest.fn();
  render(<MonthlyView year={2027} month={1} eventMap={calendar.getFullMonthlyEventMap(month)} onClickEvent={onClickEvent} onClickCreate={onClickCreate} />);
  fireEvent.keyDown(screen.getByRole("button", { name: "회의" }), { key: "Enter" });
  expect(onClickEvent).toHaveBeenLastCalledWith(expect.objectContaining({ eventId: "e1" }));
  fireEvent.keyDown(screen.getByRole("button", { name: "여행" }), { key: " " });
  expect(onClickEvent).toHaveBeenLastCalledWith(expect.objectContaining({ eventId: "e2" }));
  expect(onClickCreate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "1월 5일 화요일 일정 추가" }));
  expect(onClickCreate.mock.calls).toEqual([["2027-01-05"]]);
});

test("시간 축은 화면 언어를 따른다", async () => {
  expect([1, 12, 23].map(hourLabel)).toEqual(["오전 1시", "오후 12시", "오후 11시"]);
  await i18n.changeLanguage("en");
  expect([1, 12, 23].map(hourLabel)).toEqual(["1:00 AM", "12:00 PM", "11:00 PM"]);
  await i18n.changeLanguage("ko");
});

test("지금 시각의 선은 오늘 칸에만 있다", () => {
  const today = todayKey();
  const week = (days: string[]) =>
    render(<WeeklyView isMounted dayList={days} eventMap={new Map(days.map((day) => [day, []]))} onClickEvent={jest.fn()} />);
  const { container, unmount } = week(["2020-03-02", today, "2020-03-04"]);
  const lines = container.querySelectorAll("[data-now]");
  expect(lines).toHaveLength(1);
  expect(lines[0].parentElement).toHaveClass("todayColumn");
  unmount();
  expect(week(["2020-03-02"]).container.querySelector("[data-now]")).toBeNull();
});

test("주 보기를 다시 그려도 일정 칸은 그대로라, 일정 창을 닫으면 초점이 돌아온다", () => {
  const calendar = new Calendar({ startDate: "2026-12-27", endDate: "2027-01-02" });
  calendar.addCustomEvents([{ _id: "e1", title: "회의", start: "2026-12-30T01:00:00Z", end: "2026-12-30T02:00:00Z", scope: "personal" }], "personalCalendar");
  const week = () => <WeeklyView isMounted dayList={["일", "월", "화", "수", "목", "금", "토"]} eventMap={calendar._eventMap} onClickEvent={jest.fn()} />;
  const { rerender } = render(week());
  const event = screen.getByText("회의").closest("[role=button]") as HTMLElement;
  event.focus();
  rerender(week());
  expect(event).toBeInTheDocument();
  expect(event).toHaveFocus();
});

test("주 보기는 지금 시각이나 첫 일정이 보이게 열린다", () => {
  const event = (day: string, hour: number) => ({
    id: `${day}-${hour}`, title: "수업", isAllday: false, startTimeText: `${day} ${String(hour).padStart(2, "0")}:00:00`, endTimeText: `${day} 23:30:00`,
  }) as any;
  const focusTop = (map: Map<string, any[]>) => {
    const { container, unmount } = render(<WeeklyView isMounted dayList={["월"]} eventMap={map} onClickEvent={jest.fn()} />);
    const top = parseFloat((container.querySelector(".focus_place") as HTMLElement).style.top);
    unmount();
    return top / 80;
  };
  const today = todayKey();
  expect(focusTop(new Map([["2020-03-02", [event("2020-03-02", 14), event("2020-03-02", 9)]]]))).toBe(9);
  expect(focusTop(new Map([[today, [event(today, 23)]]]))).toBeCloseTo(Math.max(23, hoursIntoDay()), 1);
  expect(focusTop(new Map([[today, [event(today, 0)]]]))).toBeCloseTo(hoursIntoDay(), 1);
  expect(focusTop(new Map([["2020-03-02", []]]))).toBeCloseTo(hoursIntoDay(), 1);
});

test("종일 일정은 겹치지 않으면 주·월 보기 모두 첫 줄에 놓인다", () => {
  const calendar = new Calendar({ startDate: "2027-02-01", endDate: "2027-04-30" });
  const event = (title: string, start: string, end: string) => ({ _id: title, title, start: `${start}T00:00:00Z`, end: `${end}T00:00:00Z`, isAllDay: true, scope: "personal" });
  calendar.addCustomEvents([event("답사", "2027-03-08", "2027-03-10"), event("생일", "2027-03-12", "2027-03-12")], "personalCalendar");
  const first = new DateItem({ text: "2027-03-07" });
  const onClickEvent = jest.fn();
  const week = render(<WeeklyView isMounted dayList={["일", "월", "화", "수", "목", "금", "토"]} eventMap={calendar.getEventMap(first, first.getDateItemAfter(6))} onClickEvent={onClickEvent} />);
  expect([screen.getByText("답사"), screen.getByText("생일")].map((one) => one.style.top)).toEqual(["0px", "0px"]);
  fireEvent.click(screen.getByText("생일"));
  expect(onClickEvent).toHaveBeenCalledWith(expect.objectContaining({ eventId: "생일" }));
  week.unmount();
  render(<MonthlyView year={2027} month={3} eventMap={calendar.getFullMonthlyEventMap(new DateItem({ fields: { yyyy: 2027, mm: 3, dd: 1 } }))} onClickEvent={onClickEvent} />);
  const cell = (day: string) => document.querySelector(`[data-value="${day}"]`) as HTMLElement;
  expect(cell("2027-03-09").querySelector(".spanSpacer")).not.toBeNull();
  expect(cell("2027-03-12").querySelector(".spanSpacer")).toBeNull();
});
