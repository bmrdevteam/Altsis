/**
 * 화면 시각(schoolTime.ts의 screen* 함수와 format.ts).
 * (가) 시간대를 저장하지 않은 학원은 브라우저가 어느 시간대든 전과 같다 — 옛 식과 바로 견준다.
 * (나) 저장한 학원은 브라우저 시간대에 기대지 않는다.
 * (다) 서머타임이 있는 학교는 벽시계를 지킨다.
 */
import i18n from "./index";
import {
  formatDate,
  formatDateTime,
  formatDateTimeWithWeekday,
  formatFullDateTime,
  formatLongDate,
  formatLongDay,
  formatShortDate,
  formatShortDateTime,
  weekdayLabel,
  withSchoolZone,
} from "./format";
import {
  schoolZoneLabel,
  screenClock,
  screenDateOnlyKey,
  screenDatetimeLocal,
  screenDayKey,
  screenDayStart,
  screenInstant,
  screenParts,
  screenTextToInstant,
  setSchoolTimeSetting,
  zoneAbbreviation,
} from "./schoolTime";
import { BROWSER_ZONES, useBrowserZone } from "./testing/fixtures/browserZone";
import { DATE_TEXTS, INSTANTS } from "./testing/fixtures/screenTimeCases";

const SEOUL = "Asia/Seoul";
const NY = "America/New_York";
const pad = (n: number) => String(n).padStart(2, "0");

afterEach(async () => {
  setSchoolTimeSetting(null);
  await i18n.changeLanguage("ko");
});

/** 시간대 작업 전의 식(브라우저 시각). */
const legacy = {
  parts: (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getDay()],
  dayKey: (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
  datetimeLocal: (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`,
  dateTime: (v: string, locale: string) =>
    new Date(v).toLocaleString(locale, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }),
  date: (v: string, locale: string) => new Date(v).toLocaleDateString(locale, { year: "numeric", month: "2-digit", day: "2-digit" }),
  shortDate: (v: string, locale: string) => new Date(v).toLocaleDateString(locale, { month: "2-digit", day: "2-digit" }),
  withWeekday: (v: string, locale: string) =>
    new Date(v).toLocaleString(locale, { year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit" }),
  weekday: (day: number, locale: string) => new Date(2023, 0, 1 + day).toLocaleDateString(locale, { weekday: "short" }),
  long: (d: Date, parts: "y" | "ym" | "ymd" | "ymdw" | "mdw", locale: string) =>
    d.toLocaleDateString(locale, {
      year: parts === "mdw" ? undefined : "numeric",
      month: parts === "y" ? undefined : "long",
      day: parts === "y" || parts === "ym" ? undefined : "numeric",
      weekday: parts === "ymdw" || parts === "mdw" ? "long" : undefined,
    }),
};
const LONG_PARTS = ["y", "ym", "ymd", "ymdw", "mdw"] as const;

/** 저장한 학원의 글(브라우저마다 같아야 한다) */
const zonedTexts = () =>
  INSTANTS.map((iso) => [
    screenDayKey(iso),
    screenClock(iso),
    screenDatetimeLocal(iso),
    screenDateOnlyKey(iso),
    formatDateTime(iso),
    formatDate(iso),
    formatShortDate(iso),
    formatShortDateTime(iso),
    formatFullDateTime(iso),
    formatDateTimeWithWeekday(iso),
    formatLongDate(new Date(iso), "ymdw"),
    zoneAbbreviation(iso),
  ]);
const zonedSeen: Record<string, string> = {};

describe.each(BROWSER_ZONES)("브라우저 시간대 %s", (browserZone) => {
  useBrowserZone(browserZone);

  describe("(가) 시간대를 저장하지 않은 학원", () => {
    test("순간을 읽는 셈이 브라우저 시각 그대로다", () => {
      for (const iso of INSTANTS) {
        const d = new Date(iso);
        const p = screenParts(iso);
        expect([p.year, p.month, p.day, p.hour, p.minute, p.weekday]).toEqual(legacy.parts(d));
        expect(screenDayKey(iso)).toBe(legacy.dayKey(d));
        expect(screenDateOnlyKey(iso)).toBe(legacy.dayKey(d));
        expect(screenClock(iso)).toBe(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
        expect(screenDatetimeLocal(iso)).toBe(legacy.datetimeLocal(d));
      }
      for (const text of DATE_TEXTS) expect(screenDateOnlyKey(text)).toBe(legacy.dayKey(new Date(text)));
    });

    test("벽시계를 순간으로 바꾸는 셈이 new Date(년, 월, 일, 시, 분) 그대로다", () => {
      const walls = [
        [2026, 12, 21, 0, 0, 0, 0],
        [2026, 12, 31, 23, 59, 59, 999],
        [2026, 3, 8, 2, 30, 0, 0],
        [2026, 11, 1, 1, 30, 0, 0],
        [2026, 0, 1, 0, 0, 0, 0],
        [2026, 13, 0, 23, 59, 59, 999],
      ];
      for (const [year, month, day, hour, minute, second, ms] of walls) {
        expect(screenInstant({ year, month, day, hour, minute, second }, ms).toISOString()).toBe(
          new Date(year, month - 1, day, hour, minute, second, ms).toISOString()
        );
      }
      for (const text of DATE_TEXTS) {
        const [y, m, d] = text.split("-").map(Number);
        expect(screenDayStart(text).toISOString()).toBe(new Date(y, m - 1, d).toISOString());
        for (const time of ["00:00", "02:30", "09:05", "23:59"]) {
          expect(screenTextToInstant(`${text}T${time}`).getTime()).toBe(new Date(`${text}T${time}`).getTime());
          expect(screenTextToInstant(`${text}T${time}`).getTime()).toBe(new Date(`${text}T${time}:00`).getTime());
        }
      }
      expect(screenTextToInstant("2026-12-30T09:00:00.000Z").toISOString()).toBe("2026-12-30T09:00:00.000Z");
      expect(Number.isNaN(screenTextToInstant("아님").getTime())).toBe(true);
    });

    test.each(["ko", "en"])("날짜 글이 전과 같다(%s)", async (language) => {
      await i18n.changeLanguage(language);
      const locale = language === "ko" ? "ko-KR" : "en-US";
      for (const iso of INSTANTS) {
        expect(formatDateTime(iso)).toBe(legacy.dateTime(iso, locale));
        expect(formatDate(iso)).toBe(legacy.date(iso, locale));
        expect(formatShortDate(iso)).toBe(legacy.shortDate(iso, locale));
        expect(formatDateTimeWithWeekday(iso)).toBe(legacy.withWeekday(iso, locale));
        expect(formatFullDateTime(iso)).toBe(new Date(iso).toLocaleString(locale));
        expect(formatShortDateTime(iso)).toBe(
          new Date(iso).toLocaleString(locale, { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })
        );
        for (const parts of LONG_PARTS) {
          const d = new Date(iso);
          expect(formatLongDate(d, parts)).toBe(legacy.long(d, parts, locale));
          // 달력 날짜: 브라우저 자정으로 만든 Date를 적던 것과 같다.
          const day = { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
          expect(formatLongDay(day, parts)).toBe(legacy.long(new Date(day.year, day.month - 1, day.day), parts, locale));
        }
      }
      for (let day = 0; day < 7; day += 1) expect(weekdayLabel(day)).toBe(legacy.weekday(day, locale));
    });

    test("약어를 붙이지 않는다", () => {
      for (const iso of INSTANTS) {
        expect(schoolZoneLabel(iso)).toBe("");
        expect(withSchoolZone("12/30 18:00", iso)).toBe("12/30 18:00");
      }
    });
  });

  describe("(나) 서울로 저장한 학원", () => {
    beforeEach(() => setSchoolTimeSetting({ timezone: SEOUL }));

    test("학교 시각으로 읽고 만든다", () => {
      expect(screenDayKey("2026-12-20T15:00:00.000Z")).toBe("2026-12-21");
      expect(screenClock("2026-12-30T09:00:00.000Z")).toBe("18:00");
      expect(screenDatetimeLocal("2026-12-30T09:00:00.000Z")).toBe("2026-12-30T18:00");
      expect(screenInstant({ year: 2026, month: 12, day: 30, hour: 18 }).toISOString()).toBe("2026-12-30T09:00:00.000Z");
      expect(screenInstant({ year: 2026, month: 12, day: 31, hour: 23, minute: 59, second: 59 }, 999).toISOString()).toBe(
        "2026-12-31T14:59:59.999Z"
      );
      expect(screenInstant({ year: 2026, month: 13, day: 0 }).toISOString()).toBe("2026-12-30T15:00:00.000Z");
      expect(screenDayStart("2026-12-21").toISOString()).toBe("2026-12-20T15:00:00.000Z");
      expect(screenTextToInstant("2026-12-30T18:00").toISOString()).toBe("2026-12-30T09:00:00.000Z");
      // 종일 값(UTC 0시 정각)은 UTC 날짜, 순간은 학교 날짜
      expect(screenDateOnlyKey("2026-12-21T00:00:00.000Z")).toBe("2026-12-21");
      expect(screenDateOnlyKey("2026-12-21T15:30:00.000Z")).toBe("2026-12-22");
    });

    test("적은 마감이 같은 벽시계로 돌아온다", () => {
      for (const wall of ["2026-12-30T18:00", "2026-01-01T00:00", "2026-06-15T23:59"]) {
        expect(screenDatetimeLocal(screenTextToInstant(wall))).toBe(wall);
      }
    });

    test("화면 글이 브라우저 시간대와 상관없이 같다", () => {
      zonedSeen[browserZone] = JSON.stringify(zonedTexts());
      expect(formatDate("2026-12-20T15:00:00.000Z")).toBe(
        new Date("2026-12-21T12:00:00Z").toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "UTC" })
      );
    });

    test("브라우저 시각이 학교와 다를 때만 약어를 붙인다", () => {
      const at = "2026-12-30T09:00:00.000Z";
      expect(zoneAbbreviation(at)).toBe("KST");
      expect(schoolZoneLabel(at)).toBe(browserZone === SEOUL ? "" : "KST");
      expect(withSchoolZone("12/30 18:00", at)).toBe(browserZone === SEOUL ? "12/30 18:00" : "12/30 18:00 KST");
      expect(schoolZoneLabel("아님")).toBe("");
    });
  });

  describe("(다) 뉴욕으로 저장한 학원(서머타임)", () => {
    beforeEach(() => setSchoolTimeSetting({ timezone: NY }));

    test("전환 주에도 벽시계 9시는 9시다", () => {
      // 2026-03-08 02:00에 시계가 한 시간 앞으로 간다.
      for (const day of ["2026-03-06", "2026-03-07", "2026-03-08", "2026-03-09", "2026-10-31", "2026-11-01", "2026-11-02"]) {
        const at = screenTextToInstant(`${day}T09:00`);
        expect(screenDatetimeLocal(at)).toBe(`${day}T09:00`);
        expect(screenDayKey(at)).toBe(day);
        expect(screenClock(at)).toBe("09:00");
      }
      expect(screenTextToInstant("2026-03-07T09:00").toISOString()).toBe("2026-03-07T14:00:00.000Z");
      expect(screenTextToInstant("2026-03-09T09:00").toISOString()).toBe("2026-03-09T13:00:00.000Z");
      // 없는 시각은 다음 유효 시각, 두 번 오는 시각은 앞쪽
      expect(screenDatetimeLocal(screenTextToInstant("2026-03-08T02:30"))).toBe("2026-03-08T03:00");
      expect(screenTextToInstant("2026-11-01T01:30").toISOString()).toBe("2026-11-01T05:30:00.000Z");
    });

    test("약어가 철에 따라 바뀐다", () => {
      expect(zoneAbbreviation("2026-01-15T15:00:00.000Z")).toBe("EST");
      expect(zoneAbbreviation("2026-07-15T15:00:00.000Z")).toBe("EDT");
      expect(schoolZoneLabel("2026-07-15T15:00:00.000Z")).toBe(browserZone === NY ? "" : "EDT");
    });
  });
});

test("저장한 학원의 화면 글은 세 브라우저 시간대에서 같았다", () => {
  expect(Object.keys(zonedSeen)).toEqual([...BROWSER_ZONES]);
  expect(new Set(Object.values(zonedSeen)).size).toBe(1);
});

test("약어가 없는 시간대는 GMT 꼴", () => {
  expect(zoneAbbreviation("2026-12-30T09:00:00.000Z", "Asia/Kolkata")).toMatch(/^(IST|GMT\+5:30)$/);
  expect(zoneAbbreviation("2026-12-30T09:00:00.000Z", "Asia/Tokyo")).toMatch(/^(JST|GMT\+9)$/);
});
