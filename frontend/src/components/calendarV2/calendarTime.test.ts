/**
 * 캘린더·리마인더·마감 입력의 시각.
 * (가) 시간대를 저장하지 않은 학원: 시간대 작업 전 코드에서 떠 둔 출력(screenTimeBaseline.json)·옛 식과 같다.
 * (나) 서울로 저장한 학원: 브라우저가 어디든 서울 브라우저가 보던 화면과 같다.
 * (다) 뉴욕으로 저장한 학원: 서머타임 전환 주에도 벽시계대로다.
 */
import i18n from "i18n";
import { setSchoolTimeSetting } from "i18n/schoolTime";
import { BROWSER_ZONES, useBrowserZone } from "i18n/testing/fixtures/browserZone";
import baseline from "i18n/testing/fixtures/screenTimeBaseline.json";
import { DATE_TEXTS, INSTANTS, screenTimeOutputs } from "i18n/testing/fixtures/screenTimeCases";
import { formatReminderWhen, reminderInstant, todayInputValue } from "utils/notificationFormat";
import { agendaTimeLabel, buildAgenda, dayOfMonth, todayLabel, weekdayLabel } from "./calendarAgenda";
import { Calendar, DateItem } from "./calendarData";
import {
  allDayKey,
  allDaySpan,
  daysApart,
  dayStartAfter,
  dayStartInstant,
  hoursIntoDay,
  queryRange,
  textDayKey,
  textWeekday,
  todayKey,
  visibleRange,
  wallInstant,
} from "./calendarTime";

type Outputs = ReturnType<typeof screenTimeOutputs>;
const SEOUL = "Asia/Seoul";
const NY = "America/New_York";
const pad = (n: number) => String(n).padStart(2, "0");

beforeAll(() => {
  jest.useFakeTimers();
});
afterAll(() => {
  jest.useRealTimers();
});
afterEach(() => setSchoolTimeSetting(null));

/** 시간대 작업 전 Calendar.tsx·AgendaReminders.tsx·뷰어에 있던 식 */
const legacy = {
  dayKey: (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
  visibleRange: (t: DateItem, mode: "day" | "week" | "month") => {
    if (mode === "month") {
      return {
        start: new Date(t.yyyy, t.mm - 1, 1, 0, 0, 0, 0).toISOString(),
        end: new Date(t.yyyy, t.mm, 0, 23, 59, 59, 999).toISOString(),
      };
    }
    const last = mode === "week" ? t.getDateItemAfter(6) : t;
    return {
      start: new Date(t.yyyy, t.mm - 1, t.dd, 0, 0, 0, 0).toISOString(),
      end: new Date(last.yyyy, last.mm - 1, last.dd, 23, 59, 59, 999).toISOString(),
    };
  },
  queryRange: (t: DateItem, mode: "day" | "week" | "month") => {
    if (mode === "week") {
      const from = t.getDateItemBefore(35);
      const to = t.getDateItemAfter(41);
      return { start: new Date(from.yyyy, from.mm - 1, from.dd), end: new Date(to.yyyy, to.mm - 1, to.dd) };
    }
    return { start: new Date(t.yyyy, t.mm - 2, 1), end: new Date(t.yyyy, t.mm + 1, 0) };
  },
  period: (text: string) => {
    const date = new Date(text);
    return `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`;
  },
  weekNumber: (weekStart: DateItem) => {
    const mid = weekStart.getDateItemAfter(3);
    const first = new DateItem({ fields: { yyyy: mid.yyyy, mm: mid.mm, dd: 1 } });
    const firstSunday = first.getDateItemBefore(first.weekday());
    const at = (item: DateItem) => new Date(item.yyyy, item.mm - 1, item.dd).getTime();
    return Math.floor((at(weekStart) - at(firstSunday)) / (7 * 24 * 60 * 60 * 1000)) + 1;
  },
  agendaFrom: (now: Date) => {
    const from = new Date(now);
    from.setHours(0, 0, 0, 0);
    return [from.toISOString(), new Date(from.getTime() + 15 * 24 * 60 * 60 * 1000).toISOString()];
  },
  reminderWhen: (raw: string, now: Date, clock: (d: Date) => string) => {
    const date = new Date(raw);
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const time = clock(date);
    if (date.toDateString() === now.toDateString()) return time;
    if (date.toDateString() === tomorrow.toDateString()) return i18n.t("common:cal.rem.tomorrowAt", { time });
    return `${date.getMonth() + 1}/${date.getDate()} ${time}`;
  },
  clock: (d: Date) => {
    const hours = d.getHours();
    const half = i18n.t(hours < 12 ? "common:cal.time.am" : "common:cal.time.pm");
    return i18n.t("common:cal.time.at", { half, clock: `${hours % 12 || 12}:${pad(d.getMinutes())}` });
  },
};

/** 지금 코드의 주차 셈(Calendar.tsx의 getHeaderLabels와 같은 식) */
const weekNumber = (weekStart: DateItem) => {
  const mid = weekStart.getDateItemAfter(3);
  const first = new DateItem({ fields: { yyyy: mid.yyyy, mm: mid.mm, dd: 1 } });
  return Math.floor(daysApart(first.getDateItemBefore(first.weekday()).text, weekStart.text) / 7) + 1;
};

const TARGETS = [
  [2026, 12, 20], [2026, 3, 1], [2026, 3, 8], [2026, 3, 15], [2026, 11, 1], [2026, 1, 1], [2026, 12, 31], [2026, 2, 28],
].map(([yyyy, mm, dd]) => new DateItem({ fields: { yyyy, mm, dd } }));
const MODES = ["day", "week", "month"] as const;
const week = (t: DateItem) => ({ from: t.getDateItemBefore(35), to: t.getDateItemAfter(41) });

/** 종일 일정의 순간은 저장한 학원에서 그날의 학교 시각으로 바뀌므로, 견줄 때는 제목과 글만 본다. */
const agendaView = (agendas: Outputs["agendas"]) =>
  agendas.map((agenda: any) => ({ ...agenda, upcoming: agenda.upcoming.map((item: string[]) => [item[0], item[3]]) }));

const seen: Record<string, string> = {};

describe.each(BROWSER_ZONES)("브라우저 시간대 %s", (browserZone) => {
  useBrowserZone(browserZone);

  describe("(가) 시간대를 저장하지 않은 학원", () => {
    test("일정 격자·패널·시계 글·마감 입력 글이 시간대 작업 전과 같다", () => {
      expect(screenTimeOutputs()).toEqual((baseline as Record<string, unknown>)[browserZone]);
    });

    test("보이는 범위와 읽어 둘 범위가 전과 같다", () => {
      for (const target of TARGETS) {
        for (const mode of MODES) {
          expect(visibleRange(target, mode, target.getDateItemAfter(6))).toEqual(legacy.visibleRange(target, mode));
          const range = queryRange(target, mode, week(target));
          const old = legacy.queryRange(target, mode);
          expect([range.start.toISOString(), range.end.toISOString()]).toEqual([old.start.toISOString(), old.end.toISOString()]);
        }
        expect(weekNumber(target)).toBe(legacy.weekNumber(target));
      }
    });

    test("오늘·지금·날짜 글 읽기가 전과 같다", () => {
      for (const iso of INSTANTS) {
        const now = new Date(iso);
        jest.setSystemTime(now);
        expect(todayKey()).toBe(legacy.dayKey(now));
        expect(todayInputValue()).toBe(legacy.dayKey(now));
        expect(new DateItem({}).text).toBe(legacy.dayKey(now));
        expect(hoursIntoDay()).toBe(now.getHours() + now.getMinutes() / 60);
        expect(dayOfMonth(now)).toBe(now.getDate());
        expect(weekdayLabel(now)).toBe(new Date(2023, 0, 1 + now.getDay()).toLocaleDateString("ko-KR", { weekday: "short" }));
        expect(todayLabel(now)).toBe(now.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" }));
        const [from, to] = legacy.agendaFrom(now);
        expect(dayStartInstant(todayKey()).toISOString()).toBe(from);
        expect(dayStartAfter(dayStartInstant(todayKey()), 15).toISOString()).toBe(to);
        for (const raw of INSTANTS) expect(formatReminderWhen(raw)).toBe(legacy.reminderWhen(raw, now, legacy.clock));
      }
      for (const text of DATE_TEXTS) {
        expect(allDayKey(text).split("-").map(Number).join(".")).toBe(legacy.period(text));
        expect(textWeekday(text)).toBe(new Date(text).getDay());
        expect(textDayKey(`${text} 10:00`)).toBe(text);
        expect(new DateItem({ text }).formatText(4)).toBe(
          new Date(text).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "long" })
        );
        for (const time of ["00:00", "02:30", "09:00", "23:59"]) {
          expect(wallInstant(text, time).getTime()).toBe(new Date(`${text}T${time}`).getTime());
          expect(reminderInstant(text, time).getTime()).toBe(new Date(`${text}T${time}:00`).getTime());
        }
      }
      const start = new Date("2026-12-22T00:00:00.000Z");
      expect(allDaySpan(start, start)).toEqual({ start, end: start });
    });
  });

  describe("(나) 서울로 저장한 학원", () => {
    beforeEach(() => setSchoolTimeSetting({ timezone: SEOUL }));

    test("서울 브라우저가 보던 화면과 같다", () => {
      const now = screenTimeOutputs();
      const seoul = (baseline as unknown as Record<string, Outputs>)[SEOUL];
      expect(now.grid).toEqual(seoul.grid);
      expect(now.dateItems).toEqual(seoul.dateItems);
      expect(now.clocks).toEqual(seoul.clocks);
      expect(now.datetimeLocal).toEqual(seoul.datetimeLocal);
      expect(agendaView(now.agendas)).toEqual(agendaView(seoul.agendas));
      seen[browserZone] = JSON.stringify(now);
    });

    test("범위는 학교 자정에서 끊는다", () => {
      const target = new DateItem({ fields: { yyyy: 2026, mm: 12, dd: 20 } });
      expect(visibleRange(target, "week", target.getDateItemAfter(6))).toEqual({
        start: "2026-12-19T15:00:00.000Z",
        end: "2026-12-26T14:59:59.999Z",
      });
      expect(visibleRange(target, "month", target)).toEqual({ start: "2026-11-30T15:00:00.000Z", end: "2026-12-31T14:59:59.999Z" });
      expect(queryRange(target, "month", week(target)).start.toISOString()).toBe("2026-10-31T15:00:00.000Z");
      expect(target.startInstant().toISOString()).toBe("2026-12-19T15:00:00.000Z");
    });

    test("일정 창에 적은 시각이 격자에 같은 벽시계로 보인다", () => {
      const start = wallInstant("2026-12-21", "23:30").toISOString();
      const end = wallInstant("2026-12-22", "00:30").toISOString();
      expect(start).toBe("2026-12-21T14:30:00.000Z");
      const calendar = new Calendar({ startDate: "2026-12-20", endDate: "2026-12-26" });
      calendar.addCustomEvents([{ _id: "e", title: "밤", start, end, isAllDay: false, scope: "personal" }], "personalCalendar");
      const [item] = calendar._eventMap.get("2026-12-21") || [];
      expect([item?.eventStartText, item?.eventEndText]).toEqual(["2026-12-21 23:30", "2026-12-22 00:30"]);
      // 종일 일정은 UTC 0시로 저장하고 그 날짜로 읽는다.
      const allDay = new Date("2026-12-23").toISOString();
      calendar.addCustomEvents([{ _id: "a", title: "종일", start: allDay, end: allDay, isAllDay: true, scope: "school" }], "schoolCalendar");
      expect(calendar._eventMap.get("2026-12-23")?.map((event) => event.title)).toEqual(["종일"]);
    });

    test("리마인더: 적은 시각이 같은 벽시계로 보이고, 오늘·내일은 학교 날짜로 가른다", () => {
      jest.setSystemTime(new Date("2026-12-21T14:30:00.000Z")); // 서울 12/21 23:30
      expect(todayInputValue()).toBe("2026-12-21");
      expect(formatReminderWhen(reminderInstant("2026-12-21", "23:50"))).toBe("오후 11:50");
      expect(formatReminderWhen(reminderInstant("2026-12-22", "00:10"))).toBe("내일 오전 12:10");
      expect(formatReminderWhen(reminderInstant("2026-12-30", "18:00"))).toBe("12/30 오후 6:00");
    });
  });

  describe("(다) 뉴욕으로 저장한 학원(서머타임)", () => {
    beforeEach(() => setSchoolTimeSetting({ timezone: NY }));

    test("전환 주의 일정이 벽시계대로 보인다", () => {
      const calendar = new Calendar({ startDate: "2026-03-01", endDate: "2026-03-21" });
      const days = ["2026-03-06", "2026-03-07", "2026-03-08", "2026-03-09"];
      calendar.addCustomEvents(
        days.map((day) => ({
          _id: day,
          title: day,
          start: wallInstant(day, "09:00").toISOString(),
          end: wallInstant(day, "10:00").toISOString(),
          isAllDay: false,
          scope: "school",
        })),
        "schoolCalendar"
      );
      for (const day of days) {
        const [item] = calendar._eventMap.get(day) || [];
        expect([item?.title, item?.startTimeText, item?.endTimeText]).toEqual([day, `${day} 09:00`, `${day} 10:00`]);
      }
      // 종일 일정(UTC 0시)은 뉴욕에서도 그 날짜다.
      calendar.addCustomEvents(
        [{ _id: "a", title: "종일", start: "2026-03-08T00:00:00.000Z", end: "2026-03-09T00:00:00.000Z", isAllDay: true, scope: "school" }],
        "schoolCalendar"
      );
      expect(calendar._eventMap.get("2026-03-08")?.some((event) => event.title === "종일")).toBe(true);
      expect(calendar._eventMap.get("2026-03-07")?.some((event) => event.title === "종일")).toBe(false);
    });

    test("범위·주차·패널이 전환 날에도 맞다", () => {
      const sunday = new DateItem({ fields: { yyyy: 2026, mm: 3, dd: 8 } });
      expect(visibleRange(sunday, "day", sunday)).toEqual({ start: "2026-03-08T05:00:00.000Z", end: "2026-03-09T03:59:59.999Z" });
      expect(dayStartAfter(dayStartInstant("2026-03-08"), 1).toISOString()).toBe("2026-03-09T04:00:00.000Z");
      expect([1, 8, 15, 22].map((dd) => weekNumber(new DateItem({ fields: { yyyy: 2026, mm: 3, dd } })))).toEqual([1, 2, 3, 4]);

      const now = new Date("2026-03-08T16:00:00.000Z"); // 뉴욕 3/8 12:00
      const agenda = buildAgenda(
        [
          { _id: "today", title: "오늘 종일", start: "2026-03-08T00:00:00.000Z", end: "2026-03-08T00:00:00.000Z", isAllDay: true },
          { _id: "late", title: "오늘 밤", start: wallInstant("2026-03-08", "23:30"), end: wallInstant("2026-03-08", "23:50") },
          { _id: "next", title: "내일 종일", start: "2026-03-09T00:00:00.000Z", end: "2026-03-09T00:00:00.000Z", isAllDay: true },
          { _id: "nine", title: "내일 9시", start: wallInstant("2026-03-09", "09:00"), end: wallInstant("2026-03-09", "10:00") },
        ],
        now,
        5
      );
      expect(agenda.todayCount).toBe(2);
      expect(agenda.upcoming.map((item) => [item.title, dayOfMonth(item.start), agendaTimeLabel(item)])).toEqual([
        ["오늘 밤", 8, "오후 11:30 – 11:50"],
        ["내일 종일", 9, "종일"],
        ["내일 9시", 9, "오전 9:00 – 10:00"],
      ]);
      expect(new DateItem({ date: agenda.upcoming[1].start }).text).toBe("2026-03-09");
    });
  });
});

test("저장한 학원의 캘린더는 세 브라우저 시간대에서 같았다", () => {
  expect(Object.keys(seen)).toEqual([...BROWSER_ZONES]);
  expect(new Set(Object.values(seen)).size).toBe(1);
});
