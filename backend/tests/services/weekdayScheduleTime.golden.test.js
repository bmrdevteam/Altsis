/**
 * 요일 일정의 시간대 헬퍼를 utils/schoolTime.js로 모은 뒤에도 결과가 그대로인지(골든).
 * 골든은 모으기 전 함수의 출력이다(__fixtures__/weekdayScheduleTime.golden.json의 note).
 */
import fs from "node:fs";
import path from "node:path";
import {
  addCalendarDays,
  estimateWeekdayOccurrenceCount,
  getEffectiveTodoCloseAt,
  getOpenOccurrences,
  getZonedParts,
  isInOccurrenceWindow,
  listOccurrences,
  resolveOccurrenceKey,
  shouldShowUnsubmittedTodo,
  zonedLocalToUtc,
} from "../../src/services/weekdaySchedule.js";

const golden = JSON.parse(
  fs.readFileSync(path.join(__dirname, "__fixtures__", "weekdayScheduleTime.golden.json"), "utf8")
);

/**
 * 옛 구현은 서머타임이 바뀌는 날에 한 시간 어긋난 답을 냈다(오프셋을 한 번만 재서). 아무도 서울 밖 시간대를
 * 넘기지 않아 드러나지 않았다. 그 네 날만 견주지 않고, 새 답은 tests/utils/schoolTime.test.js가 고정한다.
 */
const OLD_WAS_WRONG = new Set([
  "America/New_York 2026-3-8",
  "America/New_York 2026-11-1",
  "Europe/Berlin 2026-3-29",
  "Europe/Berlin 2026-10-25",
]);

describe.each(["UTC", "Asia/Seoul", "America/New_York"])("서버 시간대 %s", (serverZone) => {
  const before = process.env.TZ;

  beforeAll(() => {
    process.env.TZ = serverZone;
  });

  afterAll(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });

  test("getZonedParts는 모든 시간대에서 그대로다", () => {
    for (const [zone, ms, expected] of golden.parts) {
      expect([zone, ms, getZonedParts(new Date(ms), zone)]).toEqual([zone, ms, expected]);
    }
    for (const [ms, expected, fromText] of golden.defaults) {
      expect(getZonedParts(new Date(ms))).toEqual(expected);
      expect(getZonedParts(new Date(ms).toISOString())).toEqual(fromText);
    }
  });

  test("zonedLocalToUtc는 서울에서 모두 그대로이고, 다른 시간대는 서머타임이 바뀌는 날만 다르다", () => {
    let compared = 0;
    for (const [zone, wall, expected] of golden.toUtc) {
      if (OLD_WAS_WRONG.has(`${zone} ${wall[0]}-${wall[1]}-${wall[2]}`)) continue;
      compared += 1;
      expect([zone, wall, zonedLocalToUtc(...wall, zone).toISOString()]).toEqual([zone, wall, expected]);
    }
    expect(compared).toBe(golden.toUtc.length - 4 * 48);
    for (const [wall, expected] of golden.toUtcDefault) {
      expect([wall, zonedLocalToUtc(...wall).toISOString()]).toEqual([wall, expected]);
    }
  });

  test("addCalendarDays와 회차 목록은 그대로다", () => {
    for (const [args, expected] of golden.addCal) {
      expect([args, addCalendarDays(...args)]).toEqual([args, expected]);
    }
    for (const [form, expected] of golden.occurrences) {
      expect(JSON.parse(JSON.stringify(listOccurrences(form)))).toEqual(expected);
    }
  });
});

describe("회차를 학교 시간대로 센다", () => {
  const NY = "America/New_York";
  const form = (openAt, closeAt, schedule) => ({
    settings: { requiredMode: true, allowMultipleResponses: true, openAt, closeAt, weekdaySchedule: { enabled: true, ...schedule } },
  });
  // 뉴욕 3월 첫 두 주(서머타임이 3월 8일에 시작): 매주 월 09:00~17:00
  const nyForm = form("2026-03-01T05:00:00.000Z", "2026-03-15T03:59:00.000Z", { daysOfWeek: [1], startTime: "09:00", endTime: "17:00", endDayOffset: 0 });
  const windows = (list) => list.map((occ) => [occ.key, occ.windowStart.toISOString(), occ.windowEnd.toISOString(), occ.dayOfWeek]);

  test("뉴욕: 요일과 시각은 뉴욕 벽시계다(서머타임을 넘어도 09:00)", () => {
    expect(windows(listOccurrences(nyForm, NY))).toEqual([
      ["2026-03-02", "2026-03-02T14:00:00.000Z", "2026-03-02T22:00:00.000Z", 1],
      ["2026-03-09", "2026-03-09T13:00:00.000Z", "2026-03-09T21:00:00.000Z", 1],
    ]);
    // 시간대를 주지 않으면 서울이다(예전과 같다).
    expect(windows(listOccurrences(nyForm))).toEqual(windows(listOccurrences(nyForm, "Asia/Seoul")));
    expect(windows(listOccurrences(nyForm))[0]).toEqual(["2026-03-02", "2026-03-02T00:00:00.000Z", "2026-03-02T08:00:00.000Z", 1]);
  });

  test("뉴욕: 열린 회차·제출 대상·마감도 같은 시간대로 본다", () => {
    const now = new Date("2026-03-09T13:30:00.000Z"); // 뉴욕 월요일 09:30, 서울 월요일 22:30(닫힘)
    expect(getOpenOccurrences(nyForm, now, NY).map((occ) => occ.key)).toEqual(["2026-03-09"]);
    expect(getOpenOccurrences(nyForm, now)).toEqual([]);
    expect(isInOccurrenceWindow(nyForm, now, NY)).toBe(true);
    expect(resolveOccurrenceKey(nyForm, now, null, [], NY).occurrence.key).toBe("2026-03-09");
    expect(resolveOccurrenceKey(nyForm, now, null, []).error).toBeTruthy();
    expect(getEffectiveTodoCloseAt(nyForm, now, [], NY).toISOString()).toBe("2026-03-09T21:00:00.000Z");
    expect(shouldShowUnsubmittedTodo(nyForm, [], now, { zone: NY })).toBe(true);
    expect(shouldShowUnsubmittedTodo(nyForm, [], now)).toBe(false);
    expect(estimateWeekdayOccurrenceCount(nyForm, NY)).toBe(2);
    expect(addCalendarDays(2026, 3, 7, 2, NY)).toEqual({ year: 2026, month: 3, day: 9 });
  });
});
