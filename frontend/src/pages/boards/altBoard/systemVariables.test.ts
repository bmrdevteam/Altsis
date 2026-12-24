/**
 * 「오늘」과 양식 조건의 자동 값. 예전에는 날짜만 UTC(`toISOString().slice(0, 10)`)라 한국 0~9시에 어제였고,
 * 시각·요일(브라우저 시각)과 기준이 달랐다. 이제 셋 다 같은 기준이다:
 * 시간대를 저장한 학원은 학교 시각, 아니면 브라우저 시각.
 * 서버 쪽 짝은 backend/tests/services/schoolToday.test.js — 기대값을 같은 글자로 둔다.
 *
 * 브라우저 시간대는 시험 안에서 바꿀 수 없다(jsdom 안의 process.env.TZ는 Date에 닿지 않는다).
 * 그래서 「브라우저 시각」 시험은 시험을 띄운 시간대(TZ=UTC·Asia/Seoul·America/New_York로 띄워 본다)의 값과 견준다.
 */
import { nowParts, setSchoolTimeSetting, todayKey, zonedParts } from "i18n/schoolTime";
import { systemVariableValue } from "./systemVariables";
import { WEEKDAY_LABELS } from "./weekdaySchedule";

const NY = "America/New_York";
const SEOUL = "Asia/Seoul";
const BROWSER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
/** 한국 3월 2일(월) 0:30이 브라우저 시간대마다 무엇인지. 서버 시험과 같은 글자다. */
const DAWN_BY_ZONE: Record<string, string[]> = {
  UTC: ["2026-03-01", "15:30", "일"],
  [SEOUL]: ["2026-03-02", "00:30", "월"],
  [NY]: ["2026-03-01", "10:30", "일"],
};
/** 예전 식. 한국 9시 이후에는 새 식과 같아야 한다. */
const utcDay = (now: Date) => now.toISOString().slice(0, 10);
const kst = (stamp: string) => new Date(`${stamp}+09:00`);
const pad = (value: number) => String(value).padStart(2, "0");
const values = (at: Date) => ["_system_date", "_system_time", "_system_day"].map((id) => systemVariableValue(id, at));
const valuesIn = (at: Date, zone: string) => {
  const parts = zonedParts(at, zone);
  return [`${parts.year}-${pad(parts.month)}-${pad(parts.day)}`, `${pad(parts.hour)}:${pad(parts.minute)}`, WEEKDAY_LABELS[parts.weekday]];
};
const dawn = kst("2026-03-02T00:30:00");
const inSeoul = BROWSER_ZONE === SEOUL ? test : test.skip;

afterEach(() => setSchoolTimeSetting(null));

describe("시간대를 저장하지 않은 학원", () => {
  test("브라우저의 현지 날짜·시각·요일이다(UTC가 아니다)", () => {
    for (const at of [dawn, kst("2026-03-02T08:30:00"), kst("2026-03-02T09:30:00"), kst("2026-12-31T23:59:00"), kst("2026-07-01T13:05:00")]) {
      expect(values(at)).toEqual(valuesIn(at, BROWSER_ZONE));
      expect(todayKey(at)).toBe(valuesIn(at, BROWSER_ZONE)[0]);
    }
    if (DAWN_BY_ZONE[BROWSER_ZONE]) expect(values(dawn)).toEqual(DAWN_BY_ZONE[BROWSER_ZONE]);
  });

  inSeoul("한국 사용자: 새벽 0:30·8:30에 오늘이고 서버(서울)와 같은 값이다", () => {
    expect(utcDay(dawn)).toBe("2026-03-01"); // 예전 식의 「오늘」
    expect(values(dawn)).toEqual(["2026-03-02", "00:30", "월"]);
    expect(values(kst("2026-03-02T08:30:00"))).toEqual(["2026-03-02", "08:30", "월"]);
    expect(nowParts(dawn)).toEqual({ year: 2026, month: 3, day: 2, hour: 0, minute: 30, second: 0, weekday: 1 });
  });

  inSeoul("한국 사용자: 9시부터 자정까지는 예전 식과 같다", () => {
    expect(values(kst("2026-03-02T09:30:00"))).toEqual(["2026-03-02", "09:30", "월"]);
    for (const date of ["2026-03-02", "2026-12-31", "2028-02-29"]) {
      for (let hour = 9; hour < 24; hour += 1) {
        const now = kst(`${date}T${pad(hour)}:15:00`);
        expect(todayKey(now)).toBe(utcDay(now));
      }
    }
  });
});

describe("시간대를 저장한 학원은 어느 브라우저에서나 학교의 값이다", () => {
  test("서울: 한국의 3월 2일 월요일 0:30 — 서버와 같은 값", () => {
    setSchoolTimeSetting({ timezone: SEOUL });
    expect(values(dawn)).toEqual(["2026-03-02", "00:30", "월"]);
    expect(values(kst("2026-03-02T08:30:00"))).toEqual(["2026-03-02", "08:30", "월"]);
    expect(todayKey(kst("2026-03-01T23:59:59"))).toBe("2026-03-01");
    expect(todayKey(kst("2026-03-02T00:00:00"))).toBe("2026-03-02");
    expect(nowParts(dawn)).toEqual({ year: 2026, month: 3, day: 2, hour: 0, minute: 30, second: 0, weekday: 1 });
  });

  test("서울: 9시부터 자정까지는 예전 식과 같다", () => {
    setSchoolTimeSetting({ timezone: SEOUL });
    expect(values(kst("2026-03-02T09:30:00"))).toEqual(["2026-03-02", "09:30", "월"]);
    for (const date of ["2026-03-02", "2026-12-31", "2028-02-29"]) {
      for (let hour = 9; hour < 24; hour += 1) {
        const now = kst(`${date}T${pad(hour)}:15:00`);
        expect(todayKey(now)).toBe(utcDay(now));
        expect(todayKey(now)).toBe(date);
      }
    }
  });

  test("뉴욕: 뉴욕의 값", () => {
    setSchoolTimeSetting({ timezone: NY });
    expect(values(dawn)).toEqual(["2026-03-01", "10:30", "일"]);
    expect(todayKey(new Date("2026-03-02T04:59:59Z"))).toBe("2026-03-01");
    expect(todayKey(new Date("2026-03-02T05:00:00Z"))).toBe("2026-03-02");
  });
});

test("모르는 이름은 빈 글, 시각을 주지 않으면 지금", () => {
  expect(systemVariableValue("_system_other", dawn)).toBe("");
  expect(systemVariableValue("_system_date")).toBe(todayKey());
});
