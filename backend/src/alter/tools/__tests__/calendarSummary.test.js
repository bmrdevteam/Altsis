import { calendarSummary } from "../defs/getCalendar.tool.js";

describe("학교 일정 요약(2026-12-11 측정: 매일 묵상 같은 일과가 행사와 한데 나열됨)", () => {
  test("되풀이 일정과 그 밖의 일정을 나눠 센다", () => {
    const items = [
      { title: "묵상", start: "2026-12-07 08:30", repeats: "매일" },
      { title: "묵상", start: "2026-12-08 08:30", repeats: "매일" },
      { title: "예배", start: "2026-12-09 09:00", repeats: "매주" },
      { title: "학부모 공개수업", start: "2026-12-10 10:00" },
    ];
    expect(calendarSummary(items)).toBe("학교 일정 4건: 되풀이 일정 2가지(repeats), 그 밖의 일정 1건");
  });

  test("되풀이 일정이 없으면 건수만", () => {
    expect(calendarSummary([{ title: "체육대회" }])).toBe("학교 일정 1건");
    expect(calendarSummary([])).toBe("학교 일정 없음");
  });
});
