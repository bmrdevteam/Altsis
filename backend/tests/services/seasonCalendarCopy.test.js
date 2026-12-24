/**
 * 학기 복사의 일정 날짜 옮기기. 골든은 컨트롤러가 서버 시간대(서울)로 셈하던 때의 출력이다.
 */
import fs from "node:fs";
import path from "node:path";
import { adjustRecurringEventDates, shiftEventByDays } from "../../src/services/seasonCalendarCopy.js";
import { SERVER_ZONES, isoOf, useServerZone } from "./_serverZones.js";

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, "__fixtures__", "seasonCalendarCopy.golden.json"), "utf8"));
const NY = "America/New_York";
const copy = (value) => JSON.parse(JSON.stringify(value));
const shape = (out) =>
  out
    ? { start: isoOf(out.start), end: isoOf(out.end), recurrence: { type: out.recurrence.type, endDate: isoOf(out.recurrence.endDate) }, title: out.title, hasId: out._id !== undefined }
    : null;

describe.each(SERVER_ZONES)("서버 시간대 %s", (serverZone) => {
  useServerZone(serverZone);

  test("서울: 반복 일정 옮기기가 골든과 같다", () => {
    expect(golden.adjusted.filter((item) => item[3]).length).toBeGreaterThan(100);
    for (const [event, periodStart, periodEnd, expected] of golden.adjusted) {
      expect([event._id, shape(adjustRecurringEventDates(copy(event), new Date(periodStart), new Date(periodEnd)))]).toEqual([event._id, expected]);
      expect(shape(adjustRecurringEventDates(copy(event), new Date(periodStart), new Date(periodEnd), "Asia/Seoul"))).toEqual(expected);
    }
  });

  test("서울: 반복 없는 일정 옮기기가 골든과 같다", () => {
    for (const [event, sourceStart, newStart, start, end] of golden.shifted) {
      const dayOffset = (new Date(newStart).getTime() - new Date(sourceStart).getTime()) / 86400000;
      const out = shiftEventByDays(copy(event), dayOffset);
      expect([event._id, isoOf(out.start), isoOf(out.end), out._id]).toEqual([event._id, start, end, undefined]);
    }
  });

  const weekly = (start, end, type = "weekly") => ({ _id: "x", title: "조회", start, end, recurrence: { type, endDate: "2026-07-01T00:00:00.000Z" } });

  test("뉴욕: 매주 일정은 뉴욕 요일과 벽시계를 지킨다(겨울 학기 → 여름 학기)", () => {
    // 2026-01-12(월) 19:30 EST = 01-13T00:30Z. UTC로는 화요일이지만 뉴욕 월요일이다.
    const out = adjustRecurringEventDates(weekly("2026-01-13T00:30:00.000Z", "2026-01-13T01:30:00.000Z"), new Date("2026-08-26"), new Date("2026-12-18"), NY);
    // 새 학기(8월 26일 수요일) 뒤 첫 월요일 8월 31일 19:30 EDT = 23:30Z
    expect(shape(out)).toEqual({ start: "2026-08-31T23:30:00.000Z", end: "2026-09-01T00:30:00.000Z", recurrence: { type: "weekly", endDate: "2026-12-18T00:00:00.000Z" }, title: "조회", hasId: false });
    // 서울로 풀면 서울 화요일 09:30이다.
    expect(shape(adjustRecurringEventDates(weekly("2026-01-13T00:30:00.000Z", "2026-01-13T01:30:00.000Z"), new Date("2026-08-26"), new Date("2026-12-18"))).start).toBe("2026-09-01T00:30:00.000Z");
  });

  test("뉴욕: 매일·매달 일정의 날짜", () => {
    const daily = adjustRecurringEventDates(weekly("2026-01-12T13:00:00.000Z", "2026-01-12T13:10:00.000Z", "daily"), new Date("2026-08-26"), new Date("2026-12-18"), NY);
    expect(isoOf(daily.start)).toBe("2026-08-26T12:00:00.000Z");
    // 매달 31일 08:00 → 9월 시작 학기: 9월에는 31일이 없어 말일(30일)
    const monthly = adjustRecurringEventDates(weekly("2026-01-31T13:00:00.000Z", "2026-01-31T14:00:00.000Z", "monthly"), new Date("2026-09-01"), new Date("2026-12-18"), NY);
    expect(isoOf(monthly.start)).toBe("2026-09-30T12:00:00.000Z");
    // 매달 5일 → 8월 26일 시작 학기: 다음 달 5일
    const next = adjustRecurringEventDates(weekly("2026-01-05T13:00:00.000Z", "2026-01-05T14:00:00.000Z", "monthly"), new Date("2026-08-26"), new Date("2026-12-18"), NY);
    expect(isoOf(next.start)).toBe("2026-09-05T12:00:00.000Z");
    expect(adjustRecurringEventDates(weekly("2026-01-05T13:00:00.000Z", "2026-01-05T14:00:00.000Z", "none"), new Date("2026-08-26"), new Date("2026-12-18"), NY)).toBeNull();
  });

  test("뉴욕: 반복 없는 일정은 벽시계를 지키고, 종일 일정은 날짜만 옮긴다", () => {
    // 1월 15일 09:00 EST → 210일 뒤 8월 13일 09:00 EDT
    const timed = shiftEventByDays({ _id: "a", isAllDay: false, start: "2026-01-15T14:00:00.000Z", end: "2026-01-15T15:00:00.000Z" }, 210, NY);
    expect([isoOf(timed.start), isoOf(timed.end), timed._id]).toEqual(["2026-08-13T13:00:00.000Z", "2026-08-13T14:00:00.000Z", undefined]);
    const allDay = shiftEventByDays({ _id: "b", isAllDay: true, start: "2026-01-15T00:00:00.000Z", end: "2026-01-15T23:59:59.000Z" }, 210, NY);
    expect([isoOf(allDay.start), isoOf(allDay.end)]).toEqual(["2026-08-13T00:00:00.000Z", "2026-08-13T23:59:59.000Z"]);
  });
});
