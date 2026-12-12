import { Calendar } from "./calendarData";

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
