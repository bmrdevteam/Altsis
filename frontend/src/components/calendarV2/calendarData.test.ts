import { Calendar, computeSpanningEvents, DateItem } from "./calendarData";

// #780: 여러 날 종일 일정은 날마다 칸으로 나뉘지만, 팝업·수정 폼은 일정 전체의 시작·끝을 읽어야 한다.
describe("여러 날 일정의 전체 범위", () => {
  it("3일 종일 일정은 어느 칸에서 열어도 시작·끝이 12-21 ~ 12-23", () => {
    const calendar = new Calendar({ startDate: "2026-12-20", endDate: "2026-12-26" });
    calendar.addCustomEvents(
      [
        {
          _id: "e1",
          title: "2학기 기말고사 주간",
          start: new Date(2026, 11, 21).toISOString(),
          end: new Date(2026, 11, 23).toISOString(),
          isAllDay: true,
          scope: "school",
        },
      ],
      "schoolCalendar"
    );
    const days = ["2026-12-21", "2026-12-22", "2026-12-23"];
    for (const day of days) {
      const [item] = calendar._eventMap.get(day) || [];
      expect(item?.duration).toBe(3);
      expect([item?.eventStartText, item?.eventEndText, item?.eventIsAllday]).toEqual(["2026-12-21", "2026-12-23", true]);
    }
    // 칸 자체는 그날 기준(막대 그리기용)이라 첫 칸의 끝은 다음 날이다.
    expect(calendar._eventMap.get("2026-12-21")?.[0].endTimeText).toBe("2026-12-22");
  });

  it("여러 날 시간 일정은 칸이 종일처럼 그려져도 전체는 시간 일정", () => {
    const calendar = new Calendar({ startDate: "2026-12-20", endDate: "2026-12-26" });
    calendar.addCustomEvents(
      [
        {
          _id: "e2",
          title: "수련회",
          start: new Date(2026, 11, 21, 9, 0).toISOString(),
          end: new Date(2026, 11, 22, 17, 0).toISOString(),
          isAllDay: false,
          scope: "school",
        },
      ],
      "schoolCalendar"
    );
    const [item] = calendar._eventMap.get("2026-12-22") || [];
    expect([item?.eventStartText, item?.eventEndText, item?.eventIsAllday]).toEqual(["2026-12-21 09:00", "2026-12-22 17:00", false]);
  });
});

describe("여러 날 일정의 띠", () => {
  const allDay = (title: string, start: string, end: string) => ({
    _id: title,
    title,
    start: `${start}T00:00:00.000Z`,
    end: `${end}T00:00:00.000Z`,
    isAllDay: true,
    scope: "school",
  });
  /** 그 주(일요일 날짜)에 그려지는 띠. weekdays를 주면 그 요일만 보인다. */
  const spansOf = (events: any[], sunday: string, weekdays = [0, 1, 2, 3, 4, 5, 6]) => {
    const calendar = new Calendar({ startDate: "2026-12-01", endDate: "2027-04-30" });
    calendar.addCustomEvents(events, "schoolCalendar");
    calendar.mergeConsecutiveRecurrenceInstances();
    const first = new DateItem({ text: sunday });
    const week = calendar.getEventMap(first, first.getDateItemAfter(6));
    const days = Array.from(week.keys()).filter((key) => weekdays.includes(new DateItem({ text: key }).weekday()));
    return computeSpanningEvents(days, week).spans.map((span) => ({
      title: span.event.title,
      from: days[span.startCol],
      to: days[span.endCol],
      isContinued: span.isContinued,
      isContinuing: span.isContinuing,
      lane: span.lane,
    }));
  };
  const vacation = allDay("겨울방학", "2026-12-31", "2027-02-28");

  it("앞 주에 시작한 일정이 끝나는 주까지 이어진다", () => {
    expect(spansOf([vacation], "2026-12-27")).toEqual([
      { title: "겨울방학", from: "2026-12-31", to: "2027-01-02", isContinued: false, isContinuing: true, lane: 0 },
    ]);
    expect(spansOf([vacation], "2027-02-07")).toEqual([
      { title: "겨울방학", from: "2027-02-07", to: "2027-02-13", isContinued: true, isContinuing: true, lane: 0 },
    ]);
    expect(spansOf([vacation], "2027-02-28")).toEqual([
      { title: "겨울방학", from: "2027-02-28", to: "2027-02-28", isContinued: true, isContinuing: false, lane: 0 },
    ]);
    expect(spansOf([vacation], "2027-03-07")).toEqual([]);
  });

  it("숨긴 요일에 시작하거나 끝나도 보이는 날에 그린다", () => {
    const trip = allDay("일~수", "2027-03-14", "2027-03-17");
    expect(spansOf([trip], "2027-03-14", [1, 2, 3, 4, 5])).toEqual([
      { title: "일~수", from: "2027-03-15", to: "2027-03-17", isContinued: true, isContinuing: false, lane: 0 },
    ]);
    // 가운데 요일(화)을 숨겨도 끝나는 날에서 멈춘다
    expect(spansOf([trip], "2027-03-14", [0, 1, 3, 4])[0]).toMatchObject({ from: "2027-03-14", to: "2027-03-17", isContinuing: false });
  });

  it("매일 반복하는 종일 일정도 둘째 주에 이어진다", () => {
    const daily = Array.from({ length: 12 }, (_, i) => ({
      ...allDay("아침 묵상", "2027-03-04", "2027-03-04"),
      start: new Date(Date.UTC(2027, 2, 4 + i)).toISOString(),
      end: new Date(Date.UTC(2027, 2, 4 + i)).toISOString(),
      isRecurrenceInstance: true,
      recurrenceParentId: "daily",
      recurrence: { type: "daily" },
    }));
    expect(spansOf(daily, "2027-03-07")).toEqual([
      { title: "아침 묵상", from: "2027-03-07", to: "2027-03-13", isContinued: true, isContinuing: true, lane: 0 },
    ]);
  });

  it("이어지는 일정과 새로 시작하는 일정은 다른 줄에 그린다", () => {
    const spans = spansOf([vacation, allDay("교사 연수", "2027-01-05", "2027-01-07")], "2027-01-03");
    expect(spans.map((span) => [span.title, span.lane])).toEqual([["겨울방학", 0], ["교사 연수", 1]]);
  });

  it("겹치지 않는 일정은 길이와 상관없이 빈 첫 줄에 놓고, 줄 수는 날짜마다 센다", () => {
    const calendar = new Calendar({ startDate: "2027-03-01", endDate: "2027-03-31" });
    calendar.addCustomEvents([allDay("긴 연수", "2027-03-10", "2027-03-13"), allDay("답사", "2027-03-08", "2027-03-09"), allDay("개교기념일", "2027-03-07", "2027-03-07"), allDay("생일", "2027-03-10", "2027-03-10")], "schoolCalendar");
    const first = new DateItem({ text: "2027-03-07" });
    const week = calendar.getEventMap(first, first.getDateItemAfter(6));
    const days = Array.from(week.keys());
    const lanes = (result: ReturnType<typeof computeSpanningEvents>) => result.spans.map((span) => [span.event.title, span.lane]);
    const withSingles = computeSpanningEvents(days, week, (event) => event.isAllday);
    expect(lanes(withSingles)).toEqual([["개교기념일", 0], ["답사", 0], ["긴 연수", 0], ["생일", 1]]);
    expect(withSingles).toMatchObject({ maxLanes: 2, colLanes: [1, 1, 1, 2, 1, 1, 1] });
    const multiOnly = computeSpanningEvents(days, week);
    expect(lanes(multiOnly)).toEqual([["답사", 0], ["긴 연수", 0]]);
    expect(multiOnly.colLanes).toEqual([0, 1, 1, 1, 1, 1, 1]);
  });
});
