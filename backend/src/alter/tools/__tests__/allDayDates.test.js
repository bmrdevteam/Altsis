import { allDayLabel, allDayParts, seoulStamp } from "../lib/wallTime.js";
import { calendarByDay } from "../defs/getMyCalendar.tool.js";

describe("#901 종일 일정 날짜는 캘린더 화면과 같게 한국 시간 날짜로 읽는다", () => {
  test("캘린더·Alter가 저장하는 UTC 자정 값은 그 날짜 그대로", () => {
    expect(allDayParts(new Date("2026-12-16T00:00:00Z"))).toBe("2026-12-16");
    expect(seoulStamp("2026-12-18T00:00:00Z", true)).toBe("2026-12-18");
  });

  test("끝이 UTC 15시 뒤로 저장된 종일 일정은 화면처럼 다음 날까지로 읽는다", () => {
    expect(seoulStamp("2026-12-18T23:59:59.999Z", true)).toBe("2026-12-19");
    expect(allDayLabel(new Date("2026-12-18T23:59:59.999Z"))).toMatch(/12월 19일/);
  });

  test("한국 자정(전날 15시 UTC)으로 저장된 시작도 그 날로 읽는다", () => {
    expect(seoulStamp("2026-12-15T15:00:00Z", true)).toBe("2026-12-16");
  });

  test("날짜별 목록도 화면과 같은 날까지 적는다", () => {
    const items = [{ title: "기말고사", start: seoulStamp("2026-12-16T00:00:00Z", true), end: seoulStamp("2026-12-18T23:59:59.999Z", true), allDay: true, kind: "school" }];
    const byDay = calendarByDay(items, "2026-12-13", "2026-12-19");
    expect(byDay).toContain("12월 19일(토): 종일 기말고사");
  });
});
