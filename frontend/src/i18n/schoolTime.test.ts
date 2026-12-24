/**
 * 학교 시간대 헬퍼. 브라우저(시험 프로세스)가 어느 시간대든 결과가 같아야 하고,
 * 서버(backend/tests/utils/schoolTime.test.js)와 같은 답이어야 한다 — 기대값을 같은 글자로 둔다.
 */
import {
  addDays,
  dateOnlyKey,
  dayKey,
  displayTimeZone,
  endOfDayUtc,
  hasSchoolTimeZone,
  isTimeZone,
  offsetMinutes,
  schoolTimeZone,
  setSchoolTimeSetting,
  startOfDayUtc,
  timeZoneOptions,
  wallPartsToUtc,
  wallToUtc,
  weekdayOf,
  zonedParts,
} from "./schoolTime";
import { getZonedParts, zonedLocalToUtc } from "pages/boards/altBoard/weekdaySchedule";

const NY = "America/New_York";
const BERLIN = "Europe/Berlin";

afterEach(() => setSchoolTimeSetting(null));

describe.each(["UTC", "Asia/Seoul", "America/New_York"])("브라우저 시간대 %s", (browserZone) => {
  const before = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = browserZone;
  });
  afterAll(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });

  const iso = (dateKey: unknown, time: unknown, zone?: string) => wallToUtc(dateKey, time, zone)?.toISOString();

  test("그 순간의 학교 날짜·시각·요일", () => {
    const at = new Date("2026-12-23T15:30:45.000Z");
    expect(zonedParts(at, "Asia/Seoul")).toEqual({ year: 2026, month: 12, day: 24, hour: 0, minute: 30, second: 45, weekday: 4 });
    expect(zonedParts(at, NY)).toEqual({ year: 2026, month: 12, day: 23, hour: 10, minute: 30, second: 45, weekday: 3 });
    expect(dayKey(at, "Asia/Seoul")).toBe("2026-12-24");
    expect(dayKey(new Date("2026-01-01T04:59:59Z"), NY)).toBe("2025-12-31");
    expect(() => zonedParts(new Date(NaN), NY)).toThrow(RangeError);
  });

  test("서울은 고정 +9와 같다", () => {
    for (const [dateKey, time] of [
      ["2026-12-12", "00:00"],
      ["2026-03-08", "02:30"],
      ["2026-11-01", "01:30"],
      ["2024-02-29", "23:59"],
    ]) {
      expect(iso(dateKey, time, "Asia/Seoul")).toBe(new Date(`${dateKey}T${time}:00+09:00`).toISOString());
    }
    expect(offsetMinutes(new Date("2026-07-01T00:00:00Z"), "Asia/Seoul")).toBe(540);
    expect(offsetMinutes(new Date("2026-01-15T14:00:00Z"), NY)).toBe(-300);
  });

  test("서머타임: 없는 시각은 다음 유효 시각, 겹치는 시각은 앞쪽", () => {
    expect(iso("2026-03-08", "01:59", NY)).toBe("2026-03-08T06:59:00.000Z");
    expect(iso("2026-03-08", "02:30", NY)).toBe("2026-03-08T07:00:00.000Z");
    expect(iso("2026-03-08", "03:30", NY)).toBe("2026-03-08T07:30:00.000Z");
    expect(iso("2026-11-01", "01:30", NY)).toBe("2026-11-01T05:30:00.000Z");
    expect(iso("2026-11-01", "02:00", NY)).toBe("2026-11-01T07:00:00.000Z");
    expect(iso("2026-03-29", "02:30", BERLIN)).toBe("2026-03-29T01:00:00.000Z");
    expect(iso("2026-10-25", "02:30", BERLIN)).toBe("2026-10-25T00:30:00.000Z");
  });

  test("하루의 시작과 끝, 달력 날짜 셈, 틀린 글", () => {
    expect(startOfDayUtc("2026-12-24", "Asia/Seoul")?.toISOString()).toBe("2026-12-23T15:00:00.000Z");
    expect(endOfDayUtc("2026-12-24", "Asia/Seoul")?.toISOString()).toBe("2026-12-24T14:59:59.999Z");
    expect(endOfDayUtc("2026-03-08", NY)!.getTime() - startOfDayUtc("2026-03-08", NY)!.getTime() + 1).toBe(23 * 3600000);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-02-30", 1)).toBeNull();
    expect(weekdayOf("2026-12-24")).toBe(4);
    expect(wallToUtc("2026-02-30", "10:00", NY)).toBeNull();
    expect(wallToUtc("2026-12-12", "24:00", NY)).toBeNull();
    expect(wallToUtc(null, "10:00", NY)).toBeNull();
    expect(Number.isNaN(wallPartsToUtc({ year: NaN, month: 1, day: 1 }, NY).getTime())).toBe(true);
  });

  test("Date에 담긴 날짜: UTC 0시 정각이면 UTC 날짜, 아니면 학교 날짜", () => {
    expect(dateOnlyKey(new Date("2026-12-24T00:00:00.000Z"), NY)).toBe("2026-12-24");
    expect(dateOnlyKey("2026-12-24T00:00:00.000Z", "Pacific/Auckland")).toBe("2026-12-24");
    expect(dateOnlyKey(new Date("2026-12-24T00:00:00.001Z"), NY)).toBe("2026-12-23");
    expect(dateOnlyKey(new Date("2026-12-23T15:00:00.000Z"), "Asia/Seoul")).toBe("2026-12-24");
  });

  test("요일 일정의 미러 헬퍼(altBoard/weekdaySchedule.ts)와 같은 결과다", () => {
    for (const zone of ["Asia/Seoul", "UTC", NY, BERLIN]) {
      for (let hour = 0; hour < 24 * 400; hour += 11) {
        const at = new Date(Date.UTC(2026, 0, 1, hour, 17, 41));
        const { year, month, day, hour: h, minute, weekday } = zonedParts(at, zone);
        expect(getZonedParts(at, zone)).toEqual({ year, month, day, dayOfWeek: weekday, hour: h, minute });
      }
    }
    // 미러는 오프셋을 한 번만 재므로 서머타임이 없는 시간대에서만 견준다(서울이 지금 쓰는 전부다).
    for (const zone of ["Asia/Seoul", "UTC", "Asia/Kolkata"]) {
      for (let day = 1; day <= 365; day += 2) {
        for (const hour of [0, 2, 9, 23]) {
          const mine = wallPartsToUtc({ year: 2026, month: 1, day, hour, minute: 30 }, zone);
          expect(mine.toISOString()).toBe(zonedLocalToUtc(2026, 1, day, hour, 30, zone).toISOString());
        }
      }
    }
  });
});

describe("학원이 저장한 시간대", () => {
  test("저장하지 않은 학원: 화면은 브라우저 시각(undefined), 풀이는 서울", () => {
    for (const academy of [undefined, null, {}, { timezone: "" }, { timezone: null }, { timezone: "KST" }]) {
      setSchoolTimeSetting(academy);
      expect(hasSchoolTimeZone()).toBe(false);
      expect(displayTimeZone()).toBeUndefined();
      expect(schoolTimeZone()).toBe("Asia/Seoul");
    }
    expect(dayKey(new Date("2026-12-23T15:30:00Z"))).toBe("2026-12-24");
  });

  test("저장한 학원: 그 시간대로 고정하고 기본 인자도 따른다", () => {
    setSchoolTimeSetting({ timezone: NY });
    expect(hasSchoolTimeZone()).toBe(true);
    expect(displayTimeZone()).toBe(NY);
    expect(schoolTimeZone()).toBe(NY);
    expect(dayKey(new Date("2026-12-23T15:30:00Z"))).toBe("2026-12-23");
    expect(wallToUtc("2026-01-15", "09:00")?.toISOString()).toBe("2026-01-15T14:00:00.000Z");
    setSchoolTimeSetting({ timezone: "Asia/Seoul" });
    expect(displayTimeZone()).toBe("Asia/Seoul");
  });

  test("이름 검증과 고를 목록", () => {
    expect(isTimeZone("America/Argentina/Buenos_Aires")).toBe(true);
    expect(isTimeZone("UTC")).toBe(true);
    for (const name of ["", "KST", "+09:00", "Asia/Nowhere", " Asia/Seoul", null, 9]) expect(isTimeZone(name)).toBe(false);
    const options = timeZoneOptions();
    expect(options).toContain("Asia/Seoul");
    expect(options.every(isTimeZone)).toBe(true);
  });
});
