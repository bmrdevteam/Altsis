/**
 * 요일 일정의 시간대 헬퍼를 utils/schoolTime.js로 모은 뒤에도 결과가 그대로인지(골든).
 * 골든은 모으기 전 함수의 출력이다(__fixtures__/weekdayScheduleTime.golden.json의 note).
 */
import fs from "node:fs";
import path from "node:path";
import {
  addCalendarDays,
  getZonedParts,
  listOccurrences,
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
