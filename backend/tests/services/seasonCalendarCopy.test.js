/**
 * 학기 복사의 일정 날짜 옮기기. 골든은 컨트롤러가 서버 시간대(서울)로 셈하던 때의 출력에서
 * 경계 비교를 날짜로 바꾼 뒤의 것이다(마지막 날 09시 뒤에 첫 회차가 오는 8건이 null에서 일정으로 바뀌었다).
 */
import fs from "node:fs";
import path from "node:path";
import { adjustRecurringEventDates, eventStartDayKey, shiftEventByDays, startWindow, startsWithinDays } from "../../src/services/seasonCalendarCopy.js";
import { SERVER_ZONES, isoOf, useServerZone } from "./_serverZones.js";

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, "__fixtures__", "seasonCalendarCopy.golden.json"), "utf8"));
const boundary = JSON.parse(fs.readFileSync(path.join(__dirname, "__fixtures__", "seasonCopyBoundary.cases.json"), "utf8"));
const NY = "America/New_York";
const DAY_MS = 86400000;
const startOf = (out) => (out ? isoOf(out.start) : null);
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

  test("서울 골든에서 전에 빠지던 것은 새 학기 마지막 날 09시 뒤의 첫 회차뿐이다", () => {
    const lastDayLate = golden.adjusted.filter(([, , periodEnd, expected]) => expected && Date.parse(expected.start) > Date.parse(periodEnd));
    expect(lastDayLate.map(([event]) => event._id)).toEqual(["e9", "e41", "e74", "e103", "e109", "e182", "e212", "e257"]);
    for (const [, , periodEnd, expected] of lastDayLate) expect(Date.parse(expected.start)).toBeLessThan(Date.parse(periodEnd) + 15 * 3600000);
  });

  test.each(boundary.adjust)("경계(반복 일정) %s", (name, zone, event, periodStart, periodEnd, before, expected) => {
    const out = adjustRecurringEventDates(copy(event), new Date(periodStart), new Date(periodEnd), zone);
    expect(startOf(out)).toBe(expected);
    if (!out) return;
    // 길이와 종일 일정의 UTC 0시가 지켜지고, 첫 회차의 날짜는 기간 안이다.
    expect(out.end.getTime() - out.start.getTime()).toBe(Date.parse(event.end) - Date.parse(event.start));
    if (event.isAllDay) expect(out.start.getTime() % DAY_MS).toBe(0);
    expect(eventStartDayKey(out, zone) >= periodStart && eventStartDayKey(out, zone) <= periodEnd).toBe(true);
    // 전에 넣던 것은 지금도 같은 시각으로 넣는다(서울). 뉴욕 종일 일정은 전에는 UTC 0시가 아닌 시각이 됐다.
    if (before && zone === "Asia/Seoul") expect(expected).toBe(before);
  });

  test.each(boundary.within)("경계(기간 안) %s", (name, zone, event, from, to, before, expected) => {
    const days = from ? { from, to } : { to };
    expect(startsWithinDays(event, days, zone)).toBe(expected);
    // 전의 조건: 시작 순간이 [첫날 UTC 0시, 끝 날 UTC 0시] 안. 서울에서는 전에 들던 것이 빠지지 않는다.
    const at = Date.parse(event.start);
    expect((!from || at >= Date.parse(from)) && at <= Date.parse(to)).toBe(before);
    if (zone === "Asia/Seoul" && before) expect(expected).toBe(true);
    // DB에서 고르는 후보 조건은 기간에 드는 일정을 모두 덮는다.
    const window = startWindow(days);
    if (expected) expect(at <= window.$lte.getTime() && (!window.$gte || at >= window.$gte.getTime())).toBe(true);
    expect(Boolean(window.$gte)).toBe(Boolean(from));
  });

  test("종일 일정이 UTC 0시 정각이 아니게 저장돼 있으면 학교 시간대의 날짜로 읽는다", () => {
    // 서울 3월 2일 0시(= 3월 1일 15:00Z)로 저장한 종일 일정
    expect(eventStartDayKey({ start: "2026-03-01T15:00:00.000Z", isAllDay: true })).toBe("2026-03-02");
    expect(eventStartDayKey({ start: "2026-03-02T00:00:00.000Z", isAllDay: true }, NY)).toBe("2026-03-02");
    expect(eventStartDayKey({ start: "2026-03-02T00:00:00.000Z", isAllDay: false }, NY)).toBe("2026-03-01");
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
