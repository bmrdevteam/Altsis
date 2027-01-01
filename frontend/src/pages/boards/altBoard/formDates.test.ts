/**
 * 양식 날짜 칸의 시각 어댑터.
 *  - 시간대를 저장하지 않은 학원: 옮기기 전의 식(현지 getter·setHours·toLocaleDateString)과 같은 답 — 브라우저 시간대 세 곳에서.
 *    날짜 글은 얼려 두지 않고 옛 식을 여기에서 돌려 견준다(Intl이 적는 글은 실행 환경마다 다르다).
 *  - 저장한 학원: 브라우저가 어디든 학교 시각으로 같은 답.
 */
import { intlLocale } from "i18n/format";
import { setSchoolTimeSetting } from "i18n/schoolTime";
import { BROWSER_ZONES, useBrowserZone } from "i18n/testing/fixtures/browserZone";
import {
  clockLabel,
  dayKeyBriefLabel,
  dayKeyLabel,
  dayKeysBetween,
  dayKeyWeekday,
  instantLabel,
  isDayKey,
  isOutsideDateWindow,
  monthDayLabel,
  selectableDayKeys,
  TDateWindow,
} from "./formDates";
import { toLocalYmd } from "./sheetRowFilter";

/* ── 옮기기 전의 식(AltFormRenderer·AltSheetView·CommitDateInput·sheetRowFilter·CombinationGenerator에 있던 그대로) ── */
const oldWeekday = (value: string) => new Date(value + "T00:00:00").getDay();
const oldLabel = (value: string) =>
  new Date(value + "T00:00:00").toLocaleDateString(intlLocale(), { year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" });
const oldBriefLabel = (v: string, now: Date) => {
  const thisYear = now.getFullYear();
  const d = new Date(v + "T00:00:00");
  const opts: Intl.DateTimeFormatOptions = { month: "2-digit", day: "2-digit", weekday: "short" };
  if (d.getFullYear() !== thisYear) opts.year = "numeric";
  return d.toLocaleDateString(intlLocale(), opts);
};
const oldOutside = (value: string, v: TDateWindow, now: Date) => {
  if (!(v.availableFrom && v.availableUntil)) return false;
  const nowMs = now.getTime();
  const [fH, fM] = v.availableFrom.split(":").map(Number);
  const [uH, uM] = v.availableUntil.split(":").map(Number);
  const candidate = new Date(value + "T00:00:00");
  const winStart = new Date(candidate);
  winStart.setDate(winStart.getDate() - (v.availableFromDays ?? 1));
  winStart.setHours(fH, fM, 0, 0);
  const winEnd = new Date(candidate);
  winEnd.setDate(winEnd.getDate() + (v.availableUntilDays ?? 0));
  winEnd.setHours(uH, uM, 0, 0);
  return nowMs < winStart.getTime() || nowMs > winEnd.getTime();
};
const oldSelectable = (v: TDateWindow, now: Date) => {
  const availableFrom = v.availableFrom || "";
  const availableUntil = v.availableUntil || "";
  const fromDays = v.availableFromDays ?? 1;
  const untilDays = v.availableUntilDays ?? 0;
  if (!(availableFrom && availableUntil)) return [];
  const nowMs = now.getTime();
  const toDateStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const [fH, fM] = availableFrom.split(":").map(Number);
  const [uH, uM] = availableUntil.split(":").map(Number);
  const results: string[] = [];
  for (let offset = -untilDays - 1; offset <= fromDays + 1; offset++) {
    const candidate = new Date(now);
    candidate.setDate(candidate.getDate() + offset);
    candidate.setHours(0, 0, 0, 0);
    const dateStr = toDateStr(candidate);
    if (v.minDate && dateStr < v.minDate) continue;
    if (v.maxDate && dateStr > v.maxDate) continue;
    const winStart = new Date(candidate);
    winStart.setDate(winStart.getDate() - fromDays);
    winStart.setHours(fH, fM, 0, 0);
    const winEnd = new Date(candidate);
    winEnd.setDate(winEnd.getDate() + untilDays);
    winEnd.setHours(uH, uM, 0, 0);
    if (nowMs >= winStart.getTime() && nowMs <= winEnd.getTime()) results.push(dateStr);
  }
  return results;
};
const oldBetween = (min: string, max: string) => {
  const dates: string[] = [];
  const cur = new Date(min + "T00:00:00");
  const end = new Date(max + "T00:00:00");
  while (cur <= end) {
    dates.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`);
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
};
const oldLocalYmd = (value: string) => {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const DAYS = ["2026-01-01", "2026-02-28", "2026-03-07", "2026-03-08", "2026-03-09", "2026-06-15", "2026-10-31", "2026-11-01", "2026-12-31", "2027-01-01", "2028-02-29", "2026-02-30"];
const BAD = ["", "2026-13-01", "2026-1-5", "오늘", "2026-03-08T10:00"];
const NOWS = ["2026-03-08T06:30:00.000Z", "2026-03-08T07:30:00.000Z", "2026-03-08T14:59:00.000Z", "2026-03-08T15:00:00.000Z", "2026-03-09T01:00:00.000Z",
  "2026-11-01T05:30:00.000Z", "2026-11-01T06:30:00.000Z", "2026-12-31T14:59:00.000Z", "2026-12-31T15:00:00.000Z", "2027-01-01T04:59:00.000Z", "2027-01-01T05:00:00.000Z"].map((iso) => new Date(iso));
const RULES: TDateWindow[] = [
  {},
  { availableFrom: "00:00", availableUntil: "23:59" },
  { availableFrom: "18:00", availableUntil: "09:00", availableFromDays: 1, availableUntilDays: 0 },
  { availableFrom: "09:00", availableUntil: "17:30", availableFromDays: 3, availableUntilDays: 1, minDate: "2026-03-08", maxDate: "2026-11-02" },
  { availableFrom: "02:30", availableUntil: "02:30", availableFromDays: 0, availableUntilDays: 2 },
  { availableFrom: "09", availableUntil: "18:00" }, // 꼴이 틀린 시각: 전처럼 아무 날도 고를 수 없고, 검사는 막지 않는다
  { availableFrom: "12:00", availableUntil: "12:00", availableFromDays: 7, availableUntilDays: 0, minDate: "2026-03-01" },
];

afterEach(() => setSchoolTimeSetting(null));

describe.each(BROWSER_ZONES)("저장하지 않은 학원 — 브라우저 %s에서 옮기기 전과 같다", (browser) => {
  useBrowserZone(browser);

  test("요일·날짜 글", () => {
    for (const day of DAYS) {
      expect([day, dayKeyWeekday(day)]).toEqual([day, oldWeekday(day)]);
      expect([day, dayKeyLabel(day)]).toEqual([day, oldLabel(day)]);
      for (const now of [NOWS[0], NOWS[8], NOWS[10]]) expect(dayKeyBriefLabel(day, now.getFullYear())).toBe(oldBriefLabel(day, now));
    }
    for (const bad of BAD) {
      expect([bad, isDayKey(bad), Number.isNaN(dayKeyWeekday(bad))]).toEqual([bad, false, Number.isNaN(oldWeekday(bad))]);
      expect([bad, dayKeyLabel(bad)]).toEqual([bad, oldLabel(bad)]);
    }
  });

  test("고를 수 있는 시간: 검사와 고를 수 있는 날짜", () => {
    for (const rule of RULES) for (const now of NOWS) {
      expect([rule, now, selectableDayKeys(rule, now)]).toEqual([rule, now, oldSelectable(rule, now)]);
      for (const day of [...DAYS, ...BAD]) expect([rule, now, day, isOutsideDateWindow(day, rule, now)]).toEqual([rule, now, day, oldOutside(day, rule, now)]);
    }
  });

  test("날짜 범위·제출일의 날짜·시각 글", () => {
    expect(dayKeysBetween("2026-02-26", "2026-03-10")).toEqual(oldBetween("2026-02-26", "2026-03-10"));
    expect(dayKeysBetween("2026-10-30", "2026-11-03")).toEqual(oldBetween("2026-10-30", "2026-11-03"));
    expect(dayKeysBetween("2026-03-10", "2026-03-01")).toEqual([]);
    expect(dayKeysBetween("", "2026-03-01")).toEqual(oldBetween("", "2026-03-01"));
    for (const now of NOWS) {
      const iso = now.toISOString();
      expect(toLocalYmd(iso)).toBe(oldLocalYmd(iso));
      expect(clockLabel(iso)).toBe(new Date(iso).toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit" }));
      // 달 이름은 짧은 꼴로 적는다. 한국어는 긴 꼴(옮기기 전)과 글자가 같다.
      expect(monthDayLabel(iso)).toBe(new Date(iso).toLocaleDateString(intlLocale(), { month: "short", day: "numeric" }));
      expect(new Date(iso).toLocaleDateString("ko-KR", { month: "short", day: "numeric" })).toBe(
        new Date(iso).toLocaleDateString("ko-KR", { month: "long", day: "numeric" })
      );
      const stamp = { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" } as const;
      expect(instantLabel(iso, stamp)).toBe(new Date(iso).toLocaleString(intlLocale(), stamp));
    }
  });
});

describe.each(BROWSER_ZONES)("시간대를 저장한 학원 — 브라우저 %s", (browser) => {
  useBrowserZone(browser);
  const NY = "America/New_York";

  test("고를 수 있는 시간은 학교 벽시계다", () => {
    setSchoolTimeSetting({ timezone: NY });
    const rule = { availableFrom: "18:00", availableUntil: "09:00", availableFromDays: 1, availableUntilDays: 0 };
    // 3/9(월)을 고를 수 있는 때: 뉴욕 3/8 18:00(22:00Z, 서머타임) ~ 3/9 09:00(13:00Z)
    expect(isOutsideDateWindow("2026-03-09", rule, new Date("2026-03-08T21:59:00.000Z"))).toBe(true);
    expect(isOutsideDateWindow("2026-03-09", rule, new Date("2026-03-08T22:00:00.000Z"))).toBe(false);
    expect(isOutsideDateWindow("2026-03-09", rule, new Date("2026-03-09T13:00:00.000Z"))).toBe(false);
    expect(isOutsideDateWindow("2026-03-09", rule, new Date("2026-03-09T13:01:00.000Z"))).toBe(true);
    // 「오늘」도 학교 날짜다: 뉴욕 3/8 밤 9시(서울 3/9 오전)
    expect(selectableDayKeys(rule, new Date("2026-03-09T01:00:00.000Z"))).toEqual(["2026-03-09"]);
  });

  test("제출 시각·임시 저장 시각은 학교 시각으로 적는다", () => {
    setSchoolTimeSetting({ timezone: NY });
    const iso = "2026-12-24T02:05:00.000Z"; // 뉴욕 12/23 21:05
    expect(clockLabel(iso)).toBe(new Date(iso).toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit", timeZone: NY }));
    expect(monthDayLabel(iso)).toBe(new Date(iso).toLocaleDateString(intlLocale(), { month: "short", day: "numeric", timeZone: NY }));
    expect(monthDayLabel(iso)).toContain("23");
    expect(toLocalYmd(iso)).toBe("2026-12-23");
    const thisYear = Number(toLocalYmd(new Date().toISOString()).slice(0, 4)); // 올해는 학교 날짜의 해
    expect(dayKeyBriefLabel(`${thisYear}-12-23`)).toBe(dayKeyBriefLabel(`${thisYear}-12-23`, thisYear));
  });

  test("달력 날짜의 요일·글은 시간대와 상관없다", () => {
    setSchoolTimeSetting({ timezone: "Pacific/Auckland" });
    expect(DAYS.map(dayKeyWeekday)).toEqual([4, 6, 6, 0, 1, 1, 6, 0, 4, 5, 2, 1]);
    expect(dayKeysBetween("2026-03-07", "2026-03-09")).toEqual(["2026-03-07", "2026-03-08", "2026-03-09"]);
  });
});
