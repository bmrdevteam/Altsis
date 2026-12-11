import { calendarDisplay, calendarSummary, splitCalendar } from "../defs/getCalendar.tool.js";

const items = [
  { title: "묵상", start: "2026-12-07 08:30", repeats: "매일" },
  { title: "묵상", start: "2026-12-08 08:30", repeats: "매일" },
  { title: "예배", start: "2026-12-09 09:00", repeats: "매주" },
  { title: "학부모 공개수업", start: "2026-12-10 10:00" },
];

describe("학교 일정: 행사와 되풀이 일과(2026-12-11 측정: 매일 묵상 같은 일과가 행사와 한데 나열됨)", () => {
  test("되풀이 일과는 제목별로 묶고 행사는 따로 둔다", () => {
    expect(splitCalendar(items)).toEqual({
      events: [{ title: "학부모 공개수업", start: "2026-12-10 10:00" }],
      routine: [
        { title: "묵상", repeats: "매일", times: ["2026-12-07 08:30", "2026-12-08 08:30"] },
        { title: "예배", repeats: "매주", times: ["2026-12-09 09:00"] },
      ],
    });
  });

  test("요약은 행사 먼저, 화면 문구에는 내부 이름이 없다", () => {
    expect(calendarSummary(items)).toMatch(/^따로 잡힌 행사 1건/);
    expect(calendarSummary(items.slice(0, 3))).toMatch(/^따로 잡힌 행사 없음/);
    expect(calendarDisplay(items)).toBe("행사 1건 · 되풀이 일과 2가지");
    expect(calendarDisplay(items)).not.toMatch(/[a-z]/);
  });

  test("되풀이 일정이 없으면 건수만", () => {
    expect(calendarSummary([{ title: "체육대회" }])).toBe("학교 일정 1건");
    expect(calendarSummary([])).toBe("학교 일정 없음");
  });
});
