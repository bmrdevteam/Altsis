/**
 * 학교 시간대 헬퍼(utils/schoolTime.js). 서버가 어느 시간대에서 돌든 결과가 같아야 한다.
 */
import {
  DEFAULT_TIME_ZONE,
  addDays,
  dateOnlyKey,
  dayKey,
  endOfDayUtc,
  hasSchoolTimeZone,
  isTimeZone,
  offsetMinutes,
  timeZoneChange,
  timeZoneField,
  schoolTimeZone,
  startOfDayUtc,
  wallPartsToUtc,
  wallToUtc,
  weekdayOf,
  zonedParts,
} from "../../src/utils/schoolTime.js";
import * as core from "../../src/alter/core/time.js";
import * as viaUtils from "../../src/utils/schoolTime.js";
// jest 안에서는 프로세스 시간대를 바꿀 수 없다. 여기는 지금 시간대 하나로 돌고, 시간대마다 따로 띄운 확인은 serverZoneGolden.test.js(tests/tz/checkSeoulGolden.mjs)가 한다.
import { SERVER_ZONES } from "../services/_serverZones.js";

const NY = "America/New_York";
const BERLIN = "Europe/Berlin";

describe.each(SERVER_ZONES)("서버 시간대 %s", () => {
  const iso = (dateKey, time, zone) => wallToUtc(dateKey, time, zone)?.toISOString();

  test("그 순간의 학교 날짜·시각·요일을 준다", () => {
    const at = new Date("2026-12-23T15:30:45.000Z");
    expect(zonedParts(at, "Asia/Seoul")).toEqual({ year: 2026, month: 12, day: 24, hour: 0, minute: 30, second: 45, weekday: 4 });
    expect(zonedParts(at, NY)).toEqual({ year: 2026, month: 12, day: 23, hour: 10, minute: 30, second: 45, weekday: 3 });
    expect(zonedParts(at)).toEqual(zonedParts(at, DEFAULT_TIME_ZONE));
    expect(zonedParts("2026-12-23T15:30:45.000Z", "UTC").hour).toBe(15);
    expect(dayKey(at, "Asia/Seoul")).toBe("2026-12-24");
    expect(dayKey(at, NY)).toBe("2026-12-23");
    expect(dayKey(new Date("2026-01-01T04:59:59Z"), NY)).toBe("2025-12-31");
  });

  test("틀린 날짜와 틀린 시간대는 RangeError다", () => {
    expect(() => zonedParts(new Date(NaN), "Asia/Seoul")).toThrow(RangeError);
    expect(() => zonedParts(new Date(), "Mars/Olympus")).toThrow(RangeError);
  });

  test("서울은 고정 +9와 같다", () => {
    for (const [dateKey, time] of [
      ["2026-12-12", "00:00"],
      ["2026-03-08", "02:30"],
      ["2026-11-01", "01:30"],
      ["2024-02-29", "23:59"],
      ["2027-01-01", "08:59"],
    ]) {
      const fixed = new Date(`${dateKey}T${time}:00+09:00`).toISOString();
      expect(iso(dateKey, time, "Asia/Seoul")).toBe(fixed);
      expect(iso(dateKey, time)).toBe(fixed);
    }
    expect(offsetMinutes(new Date("2026-07-01T00:00:00Z"), "Asia/Seoul")).toBe(540);
    expect(offsetMinutes(new Date("2026-07-01T00:00:00Z"))).toBe(540);
  });

  test("뉴욕: 여름·겨울 오프셋을 따른다", () => {
    expect(iso("2026-01-15", "09:00", NY)).toBe("2026-01-15T14:00:00.000Z");
    expect(iso("2026-07-15", "09:00", NY)).toBe("2026-07-15T13:00:00.000Z");
    expect(offsetMinutes(new Date("2026-01-15T14:00:00Z"), NY)).toBe(-300);
    expect(offsetMinutes(new Date("2026-07-15T13:00:00Z"), NY)).toBe(-240);
    expect(offsetMinutes(new Date("2026-07-15T13:00:00Z"), "Asia/Kolkata")).toBe(330);
  });

  test("뉴욕 3월 둘째 주: 없는 시각은 다음 유효 시각이다", () => {
    expect(iso("2026-03-08", "01:59", NY)).toBe("2026-03-08T06:59:00.000Z");
    expect(iso("2026-03-08", "02:00", NY)).toBe("2026-03-08T07:00:00.000Z");
    expect(iso("2026-03-08", "02:30", NY)).toBe("2026-03-08T07:00:00.000Z");
    expect(iso("2026-03-08", "03:00", NY)).toBe("2026-03-08T07:00:00.000Z");
    expect(iso("2026-03-08", "03:30", NY)).toBe("2026-03-08T07:30:00.000Z");
    expect(iso("2026-03-08", "09:00", NY)).toBe("2026-03-08T13:00:00.000Z");
    expect(iso("2026-03-07", "02:30", NY)).toBe("2026-03-07T07:30:00.000Z");
    expect(iso("2026-03-09", "02:30", NY)).toBe("2026-03-09T06:30:00.000Z");
  });

  test("뉴욕 11월 첫 주: 겹치는 시각은 앞쪽이다", () => {
    expect(iso("2026-11-01", "00:30", NY)).toBe("2026-11-01T04:30:00.000Z");
    expect(iso("2026-11-01", "01:00", NY)).toBe("2026-11-01T05:00:00.000Z");
    expect(iso("2026-11-01", "01:30", NY)).toBe("2026-11-01T05:30:00.000Z");
    expect(iso("2026-11-01", "02:00", NY)).toBe("2026-11-01T07:00:00.000Z");
    expect(iso("2026-11-01", "09:00", NY)).toBe("2026-11-01T14:00:00.000Z");
  });

  test("UTC 동쪽(베를린)도 같은 규칙이다", () => {
    expect(iso("2026-03-29", "02:30", BERLIN)).toBe("2026-03-29T01:00:00.000Z");
    expect(iso("2026-03-29", "03:00", BERLIN)).toBe("2026-03-29T01:00:00.000Z");
    expect(iso("2026-10-25", "02:30", BERLIN)).toBe("2026-10-25T00:30:00.000Z");
    expect(iso("2026-10-25", "03:00", BERLIN)).toBe("2026-10-25T02:00:00.000Z");
  });

  test("유효한 벽시계는 되읽으면 같은 시각이다", () => {
    for (const zone of ["Asia/Seoul", NY, BERLIN, "Pacific/Auckland", "Asia/Kolkata", "UTC"]) {
      for (let day = 0; day < 370; day += 3) {
        const dateKey = addDays("2026-01-01", day);
        const utc = wallToUtc(dateKey, "12:15", zone);
        const parts = zonedParts(utc, zone);
        expect(`${dayKey(utc, zone)} ${parts.hour}:${parts.minute}`).toBe(`${dateKey} 12:15`);
      }
    }
  });

  test("하루의 시작과 끝", () => {
    expect(startOfDayUtc("2026-12-24", "Asia/Seoul").toISOString()).toBe("2026-12-23T15:00:00.000Z");
    expect(endOfDayUtc("2026-12-24", "Asia/Seoul").toISOString()).toBe("2026-12-24T14:59:59.999Z");
    // 서머타임이 바뀌는 날은 하루가 23시간·25시간이다.
    expect(endOfDayUtc("2026-03-08", NY) - startOfDayUtc("2026-03-08", NY) + 1).toBe(23 * 3600000);
    expect(endOfDayUtc("2026-11-01", NY) - startOfDayUtc("2026-11-01", NY) + 1).toBe(25 * 3600000);
    expect(startOfDayUtc("2026-02-30", NY)).toBeNull();
    expect(endOfDayUtc("내일", NY)).toBeNull();
  });

  test("틀린 글은 null이다", () => {
    for (const [dateKey, time] of [
      ["2026-02-30", "10:00"],
      ["2026-13-01", "10:00"],
      ["2026/12/12", "10:00"],
      ["2026-12-12", "24:00"],
      ["2026-12-12", "9:00"],
      ["2026-12-12", ""],
      [null, "10:00"],
      ["2026-12-12", undefined],
    ]) {
      expect(wallToUtc(dateKey, time, NY)).toBeNull();
    }
    expect(Number.isNaN(wallPartsToUtc({ year: NaN, month: 1, day: 1 }, NY).getTime())).toBe(true);
  });

  test("달력 날짜 셈은 시간대와 상관없다", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2024-02-28", 2)).toBe("2024-03-01");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDays("2026-01-01", 0)).toBe("2026-01-01");
    expect(addDays("2026-02-30", 1)).toBeNull();
    expect(addDays("2026-01-01", 0.5)).toBeNull();
    expect(weekdayOf("2026-12-24")).toBe(4);
    expect(weekdayOf("2026-03-08")).toBe(0);
    expect(weekdayOf("어제")).toBeNull();
  });

  test("Date에 담긴 날짜: UTC 0시 정각이면 UTC 날짜, 아니면 학교 날짜", () => {
    expect(dateOnlyKey(new Date("2026-12-24T00:00:00.000Z"), NY)).toBe("2026-12-24");
    expect(dateOnlyKey(new Date("2026-12-24T00:00:00.000Z"), "Asia/Seoul")).toBe("2026-12-24");
    expect(dateOnlyKey("2026-12-24T00:00:00.000Z", "Pacific/Auckland")).toBe("2026-12-24");
    expect(dateOnlyKey(new Date("2026-12-24T00:00:00.001Z"), NY)).toBe("2026-12-23");
    expect(dateOnlyKey(new Date("2026-12-23T15:00:00.000Z"), "Asia/Seoul")).toBe("2026-12-24");
    expect(dateOnlyKey(new Date("2026-12-23T15:00:00.000Z"), NY)).toBe("2026-12-23");
    expect(dateOnlyKey(new Date("2026-12-23T20:00:00.000Z"))).toBe("2026-12-24");
  });

  test("셈은 한 벌이다: utils/schoolTime.js는 alter/core/time.js의 같은 함수를 다시 내보낸다", () => {
    for (const name of ["zonedParts", "dayKey", "wallPartsToUtc", "wallToUtc", "wallClock", "fromWallClock", "addDays", "weekdayOf", "startOfDayUtc", "endOfDayUtc", "dateOnlyKey", "offsetMinutes", "isTimeZone"]) {
      expect(viaUtils[name]).toBe(core[name]);
    }
    expect(core.zonedWallTimeToUtc({ year: 2026, month: 3, day: 8, hour: 2, minute: 30, timeZone: NY })).toEqual(wallPartsToUtc({ year: 2026, month: 3, day: 8, hour: 2, minute: 30 }, NY));
  });

  // Alter가 따로 갖고 있던 옛 셈(합치기 전 alter/core/time.js의 zonedWallTimeToUtc). 무엇이 달라졌는지 남겨 둔다.
  const oldAlterWallToUtc = ({ year, month, day, hour, minute, timeZone }) => {
    const offsetAt = (ms) => {
      const p = zonedParts(new Date(ms), timeZone);
      return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms;
    };
    const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
    const offset = offsetAt(guess);
    const utc = guess - offset;
    const again = offsetAt(utc);
    return new Date(again !== offset ? guess - again : utc);
  };

  test("합치기 전 Alter의 셈과 같다 — 서머타임 경계 세 자리만 다르다(서울은 모두 같다)", () => {
    const zones = ["Asia/Seoul", "UTC", NY, BERLIN, "Asia/Kolkata"];
    const edges = { [NY]: ["2026-3-8", "2026-11-1"], [BERLIN]: ["2026-3-29", "2026-10-25"] };
    const differing = [];
    for (const zone of zones) {
      for (let day = 1; day <= 365; day += 1) {
        for (const hour of [0, 1, 2, 3, 9, 23]) {
          const wall = { year: 2026, month: 1, day, hour, minute: 30 };
          const date = new Date(Date.UTC(2026, 0, day));
          const key = `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
          const mine = core.zonedWallTimeToUtc({ ...wall, timeZone: zone }).toISOString();
          const theirs = oldAlterWallToUtc({ ...wall, timeZone: zone }).toISOString();
          if ((edges[zone] || []).includes(key)) {
            if (mine !== theirs) differing.push(`${zone} ${key} ${hour}:30 ${theirs} → ${mine}`);
          } else {
            expect(`${zone} ${key} ${hour}:30 ${mine}`).toBe(`${zone} ${key} ${hour}:30 ${theirs}`);
          }
        }
      }
    }
    // 다른 자리는 없는 시각(한 시간 앞이나 뒤가 아니라 다음 유효 시각)과 UTC 동쪽의 겹치는 시각(뒤쪽이 아니라 앞쪽) 둘뿐이다.
    // 서울 밖 시간대로 저장된 개인 루틴(AlterSchedule.timezone)의 「매일 02:30」이 이 날에만 이렇게 달라진다.
    expect(differing).toEqual([
      `${NY} 2026-3-8 2:30 2026-03-08T06:30:00.000Z → 2026-03-08T07:00:00.000Z`,
      `${BERLIN} 2026-3-29 2:30 2026-03-29T01:30:00.000Z → 2026-03-29T01:00:00.000Z`,
      `${BERLIN} 2026-10-25 2:30 2026-10-25T01:30:00.000Z → 2026-10-25T00:30:00.000Z`,
    ]);
  });
});

describe("학원의 시간대", () => {
  test("저장 요청: 없으면 그대로, 빈 값이면 지우고, 틀린 이름은 받지 않는다", () => {
    expect(timeZoneChange(undefined)).toEqual({ kind: "keep" });
    expect(timeZoneChange("")).toEqual({ kind: "clear" });
    expect(timeZoneChange(null)).toEqual({ kind: "clear" });
    expect(timeZoneChange("America/New_York")).toEqual({ kind: "set", timezone: "America/New_York" });
    for (const raw of ["KST", "+09:00", 540, { $ne: "" }, ["Asia/Seoul"], " Asia/Seoul"]) {
      expect(timeZoneChange(raw)).toEqual({ kind: "invalid" });
    }
  });

  test("IANA 지역 이름만 받는다", () => {
    for (const name of ["Asia/Seoul", "America/New_York", "America/Argentina/Buenos_Aires", "UTC", "Europe/Berlin"]) {
      expect(isTimeZone(name)).toBe(true);
    }
    for (const name of ["", " ", "KST", "EST", "+09:00", "Asia/Nowhere", "asia/seoul ", null, undefined, 9, {}, "Asia/Seoul; x", "../etc"]) {
      expect(isTimeZone(name)).toBe(false);
    }
  });

  test("저장하지 않은 학원은 서울로 풀고, 명시로 저장했는지는 따로 안다", () => {
    expect(schoolTimeZone()).toBe("Asia/Seoul");
    expect(schoolTimeZone({ academy: null })).toBe("Asia/Seoul");
    expect(schoolTimeZone({ academy: {} })).toBe("Asia/Seoul");
    expect(schoolTimeZone({ academy: { timezone: "" } })).toBe("Asia/Seoul");
    expect(schoolTimeZone({ academy: { timezone: "Mars/Olympus" } })).toBe("Asia/Seoul");
    expect(schoolTimeZone({ academy: { timezone: "America/New_York" }, school: {} })).toBe("America/New_York");
    expect(hasSchoolTimeZone({ timezone: "Asia/Seoul" })).toBe(true);
    expect(hasSchoolTimeZone({ timezone: "America/New_York" })).toBe(true);
    expect(hasSchoolTimeZone({})).toBe(false);
    expect(hasSchoolTimeZone(null)).toBe(false);
    expect(hasSchoolTimeZone({ timezone: "KST" })).toBe(false);
    expect(timeZoneField({ timezone: "America/New_York" })).toEqual({ timezone: "America/New_York" });
    expect(timeZoneField({ timezone: "KST" })).toEqual({});
    expect(timeZoneField({})).toEqual({});
    expect(timeZoneField(null)).toEqual({});
  });
});
