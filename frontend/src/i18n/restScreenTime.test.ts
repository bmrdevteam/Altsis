/**
 * 채팅·알림·자료·설정·감사 화면의 시각(T6).
 * (가) 시간대를 저장하지 않은 학원: 옮기기 전 식(아래 legacy — 옛 코드를 그대로 옮겨 적었다)과 글자까지 같다.
 * (나) 시간대를 저장한 학원: 브라우저가 어디든 학교 시각이다.
 * Intl이 적는 글은 실행 환경마다 달라 얼리지 않고, 옛 식을 그 자리에서 돌려 견준다.
 */
import i18n from "i18n";
import { presetRange } from "components/dateRangeFilter/presetRange";
import { formatDate as materialDate } from "components/material/materialView";
import { dateFormat } from "functions/functions";
import { formatAlterListTime, formatBubbleTime } from "layout/navbar/alterUi/conversationLabels";
import { formatQuoteTime } from "layout/navbar/chatUi/chatMessageExtras";
import { formatDate as dashboardDate } from "pages/admin/schools/tab/dashboardFormat";
import { formatDate as chatDate, formatTime as chatTime, isSameDay } from "pages/boards/altBoard/boardChatFormat";
import {
  auditQuery,
  dayInput,
  formatAuditClock,
  formatAuditDay,
  formatAuditTime,
  groupAuditsByDay,
} from "pages/owner/academies/tab/AlterAudit/alterAuditModel";
import { connectionDetail } from "pages/settings/tab/connectionSettingsModel";
import { tokenMeta } from "pages/settings/tab/mcpSettingsModel";
import { memoryExpiryLabel } from "pages/settings/tab/memorySettingsModel";
import { skillVersionTitle } from "pages/settings/tab/skillSettingsModel";
import { todayString } from "utils/attendance";
import { formatDateOnly } from "utils/lastContext";
import { localDateText, localDateTimeText } from "utils/localDateText";
import { postConflictMessage } from "utils/postConflict";
import { parseDateOnly } from "utils/timetableSlots";
import {
  formatDateTime,
  formatDateTimeWith,
  formatDateWith,
  formatDayWith,
  formatFullDateTime,
  formatLongDate,
  formatTimeWith,
  intlLocale,
} from "./format";
import { dayKey, sameScreenDay, screenDayKey, setSchoolTimeSetting, startOfDayUtc, zonedParts } from "./schoolTime";
import { BROWSER_ZONES, useBrowserZone } from "./testing/fixtures/browserZone";
import { DATE_TEXTS, INSTANTS } from "./testing/fixtures/screenTimeCases";

const SEOUL = "Asia/Seoul";
const NY = "America/New_York";
const LANGUAGES = ["ko", "en"] as const;
const NOW = "2026-12-21T15:30:00.000Z";
const pad = (n: number) => String(n).padStart(2, "0");
const HM = { hour: "2-digit", minute: "2-digit" } as const;

beforeAll(() => {
  jest.useFakeTimers();
});
afterAll(async () => {
  jest.useRealTimers();
  await i18n.changeLanguage("ko");
});
afterEach(() => setSchoolTimeSetting(null));

/** 옮기기 전 화면에 있던 식 */
const legacy = {
  key: (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
  time: (iso: string, options: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleTimeString(intlLocale(), options),
  date: (iso: string, options?: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString(intlLocale(), options),
  dateTime: (iso: string, options?: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString(intlLocale(), options),
  // 날을 가르는 기준만 흐른 24시간에서 달력 날(브라우저 날짜)로 바뀌었다(#2687 「어제」 고침). 글 꼴은 옛 그대로다.
  listTime: (iso: string) => {
    const date = new Date(iso);
    const now = new Date();
    const dayOf = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
    const diffDays = dayOf(now) - dayOf(date);
    if (diffDays <= 0) return date.toLocaleTimeString(intlLocale(), HM);
    if (diffDays === 1) return i18n.t("alter:history.yesterday");
    if (diffDays < 7) return i18n.t("alter:history.daysAgo", { n: diffDays });
    return date.toLocaleDateString(intlLocale(), { month: "short", day: "numeric" });
  },
  sameDay: (a: string, b: string) => {
    const da = new Date(a);
    const db = new Date(b);
    return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
  },
  material: (iso: string, withTime: boolean, now: Date) => {
    const date = new Date(iso);
    const year = date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" as const };
    return withTime
      ? date.toLocaleString(intlLocale(), { ...year, month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })
      : date.toLocaleDateString(intlLocale(), { ...year, month: "short", day: "numeric" });
  },
  dateFormat: (date: Date, opts?: "YYYY-MM-DD") => {
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return opts ? day : `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  },
  dashboard: (text: string) => {
    const d = new Date(`${text}T00:00:00`);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  },
  auditQuery: (fromDay: string, toDay: string) => ({
    from: new Date(`${fromDay}T00:00:00`).toISOString(),
    to: new Date(`${toDay}T23:59:59.999`).toISOString(),
  }),
  dayInput: (daysAgo: number, now: Date) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  },
  auditDay: (day: string) => {
    const [y, m, d] = day.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(intlLocale(), { month: "long", day: "numeric", weekday: "short" });
  },
  memory: (at: Date) => i18n.t("settings:memory.keptUntil", { date: `${at.getFullYear()}.${pad(at.getMonth() + 1)}.${pad(at.getDate())}` }),
  skillTitle: (at: Date, now: Date) => {
    const time = `${at.getHours()}:${pad(at.getMinutes())}`;
    const day = at.toLocaleDateString(intlLocale(), { year: at.getFullYear() === now.getFullYear() ? undefined : "numeric", month: "long", day: "numeric" });
    return `${day} ${time}`;
  },
  savedAt: (d: Date) => `${d.toLocaleDateString(intlLocale(), { month: "long", day: "numeric" })} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
  localDateTime: (d: Date) => `${legacy.key(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
  week: (now: Date) => {
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { from: legacy.key(monday), to: legacy.key(sunday) };
  },
  month: (now: Date) => ({
    from: legacy.key(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: legacy.key(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  }),
};

/** 화면들이 Intl에 넘기던 옵션(화면 이름: 옵션) */
const TIME_OPTIONS: Intl.DateTimeFormatOptions[] = [HM];
const DATE_OPTIONS: Array<Intl.DateTimeFormatOptions | undefined> = [
  undefined, // 보관함·연결 카드
  { month: "short", day: "numeric" }, // 대화 목록
  { year: "numeric", month: "long", day: "numeric", weekday: "long" }, // 채팅 창 날짜 줄
  { year: "numeric", month: "long", day: "numeric", weekday: "short" }, // 보드 채팅·DM 날짜 줄
  { year: "numeric", month: "long", day: "numeric" }, // 블로그 보기
  { year: "numeric", month: "short", day: "numeric" }, // 토큰
  { month: "long", day: "numeric" }, // 저장 충돌·스킬 판
];
const DATE_TIME_OPTIONS: Array<Intl.DateTimeFormatOptions | undefined> = [
  undefined, // 앱 링크 만료
  { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }, // 활동 할 일의 제출 시각
  { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }, // 글·댓글·감사 기록
  { year: "numeric", month: "short", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, // Alter 문장의 시각
  { year: "numeric", month: "short", day: "numeric", weekday: "short", timeZone: "UTC" }, // Alter 문장의 종일 날짜(UTC 날짜 그대로)
];

describe.each(BROWSER_ZONES)("저장하지 않은 학원 — 브라우저 %s에서 옮기기 전과 같다", (browser) => {
  useBrowserZone(browser);
  beforeEach(() => {
    jest.setSystemTime(new Date(NOW));
  });

  describe.each(LANGUAGES)("%s 화면", (language) => {
    beforeAll(async () => {
      await i18n.changeLanguage(language);
    });

    test.each(INSTANTS)("순간 %s", (iso) => {
      const at = new Date(iso);
      const now = new Date(NOW);
      for (const options of TIME_OPTIONS) expect(formatTimeWith(iso, options)).toBe(legacy.time(iso, options));
      for (const options of DATE_OPTIONS) expect(formatDateWith(iso, options)).toBe(legacy.date(iso, options));
      for (const options of DATE_TIME_OPTIONS) expect(formatDateTimeWith(iso, options)).toBe(legacy.dateTime(iso, options));
      expect(formatFullDateTime(iso)).toBe(legacy.dateTime(iso));
      expect(formatDateTime(iso)).toBe(legacy.dateTime(iso, DATE_TIME_OPTIONS[2]));
      expect(formatLongDate(at, "ymd")).toBe(legacy.date(iso, DATE_OPTIONS[4]));

      expect(formatAlterListTime(iso)).toBe(legacy.listTime(iso));
      expect(formatBubbleTime(iso)).toBe(legacy.time(iso, HM));
      expect(formatQuoteTime(iso)).toBe(at.toLocaleTimeString("ko-KR", HM));
      expect(chatTime(iso)).toBe(legacy.time(iso, HM));
      expect(chatDate(iso)).toBe(legacy.date(iso, DATE_OPTIONS[3]));
      expect(materialDate(iso, false, now)).toBe(legacy.material(iso, false, now));
      expect(materialDate(iso, true, now)).toBe(legacy.material(iso, true, now));
      expect(dateFormat(at)).toBe(legacy.dateFormat(at));
      expect(dateFormat(at, "YYYY-MM-DD")).toBe(legacy.dateFormat(at, "YYYY-MM-DD"));
      expect(formatAuditTime(iso)).toBe(legacy.dateTime(iso, DATE_TIME_OPTIONS[2]));
      expect(formatAuditClock(iso)).toBe(legacy.time(iso, HM));
      expect(groupAuditsByDay([{ createdAt: iso } as never])[0].day).toBe(legacy.key(at));
      expect(connectionDetail({ connectedAt: iso })).toBe(i18n.t("settings:conn.detail.connectedAt", { date: legacy.date(iso) }));
      expect(tokenMeta({ hint: "abcd", active: true, expiresAt: iso, lastUsedAt: iso } as never)).toBe(
        [
          "…abcd",
          i18n.t("settings:mcp.until", { date: legacy.date(iso, DATE_OPTIONS[5]) }),
          i18n.t("settings:mcp.lastUsed", { date: legacy.date(iso, DATE_OPTIONS[5]) }),
        ].join(" · ")
      );
      expect(memoryExpiryLabel(iso)).toBe(legacy.memory(at));
      expect(skillVersionTitle({ savedAt: iso } as never, now)).toBe(legacy.skillTitle(at, now));
      expect(postConflictMessage({ updatedAt: iso } as never).split("\n")[0]).toBe(
        i18n.t("common:conflict.postOtherAt", { when: legacy.savedAt(at) })
      );
      expect(todayString(at)).toBe(legacy.key(at));
      expect(formatDateOnly(at)).toBe(legacy.key(at));
      expect(localDateText(iso)).toBe(legacy.key(at));
      expect(localDateTimeText(iso)).toBe(legacy.localDateTime(at));
      expect(parseDateOnly(at)?.toISOString()).toBe(new Date(Date.UTC(at.getFullYear(), at.getMonth(), at.getDate())).toISOString());
      expect(screenDayKey(iso)).toBe(legacy.key(at));

      expect(presetRange("today", at)).toEqual({ from: legacy.key(at), to: legacy.key(at) });
      expect(presetRange("week", at)).toEqual(legacy.week(at));
      expect(presetRange("month", at)).toEqual(legacy.month(at));
      for (const daysAgo of [0, 1, 6, 29, 400]) expect(dayInput(daysAgo, at)).toBe(legacy.dayInput(daysAgo, at));
      for (const other of INSTANTS) {
        expect(isSameDay(iso, other)).toBe(legacy.sameDay(iso, other));
        // 채팅 창의 날짜 줄은 toDateString이 달라질 때 그렸다
        expect(screenDayKey(iso) !== screenDayKey(other)).toBe(at.toDateString() !== new Date(other).toDateString());
      }
    });

    test.each(DATE_TEXTS)("달력 날짜 %s", (text) => {
      const [year, month, day] = text.split("-").map(Number);
      expect(formatAuditDay(text)).toBe(legacy.auditDay(text));
      expect(formatDayWith({ year, month, day }, { month: "long", day: "numeric", weekday: "short" })).toBe(legacy.auditDay(text));
      expect(dashboardDate(text)).toBe(legacy.dashboard(text));
      expect(auditQuery({ fromDay: text, toDay: text })).toEqual(legacy.auditQuery(text, text));
    });
  });

  test("읽을 수 없는 날짜는 같은 날이 아니다", () => {
    expect(sameScreenDay("x", "x")).toBe(false);
    expect(isSameDay("x", INSTANTS[0])).toBe(false);
  });
});

describe.each(BROWSER_ZONES)("시간대를 저장한 학원 — 브라우저 %s", (browser) => {
  useBrowserZone(browser);
  beforeEach(() => {
    jest.setSystemTime(new Date(NOW));
  });

  describe.each([SEOUL, NY])("학교 %s", (zone) => {
    beforeEach(() => setSchoolTimeSetting({ timezone: zone }));

    test.each(INSTANTS)("순간 %s는 학교 시각으로 적힌다", (iso) => {
      const at = new Date(iso);
      const parts = zonedParts(iso, zone);
      const key = dayKey(iso, zone);
      const clock = `${pad(parts.hour)}:${pad(parts.minute)}`;
      const inZone = (options: Intl.DateTimeFormatOptions) => ({ ...options, timeZone: zone });

      expect(formatTimeWith(iso, HM)).toBe(at.toLocaleTimeString(intlLocale(), inZone(HM)));
      expect(formatDateWith(iso)).toBe(at.toLocaleDateString(intlLocale(), inZone({})));
      expect(formatBubbleTime(iso)).toBe(at.toLocaleTimeString(intlLocale(), inZone(HM)));
      expect(formatQuoteTime(iso)).toBe(at.toLocaleTimeString("ko-KR", inZone(HM)));
      expect(chatTime(iso)).toBe(at.toLocaleTimeString(intlLocale(), inZone(HM)));
      expect(formatAuditClock(iso)).toBe(at.toLocaleTimeString(intlLocale(), inZone(HM)));
      // 옵션에 준 시간대(UTC 날짜 열쇠)는 학교 시간대로 덮지 않는다
      expect(formatDateTimeWith(iso, DATE_TIME_OPTIONS[4])).toBe(at.toLocaleString(intlLocale(), DATE_TIME_OPTIONS[4]));

      expect(dateFormat(at)).toBe(`${key} ${clock}:${pad(parts.second)}`);
      expect(dateFormat(at, "YYYY-MM-DD")).toBe(key);
      expect(localDateText(iso)).toBe(key);
      expect(localDateTimeText(iso)).toBe(`${key} ${clock}`);
      expect(todayString(at)).toBe(key);
      expect(formatDateOnly(at)).toBe(key);
      expect(groupAuditsByDay([{ createdAt: iso } as never])[0].day).toBe(key);
      expect(memoryExpiryLabel(iso)).toBe(i18n.t("settings:memory.keptUntil", { date: key.split("-").join(".") }));
      expect(parseDateOnly(at)?.toISOString()).toBe(`${key}T00:00:00.000Z`);
      expect(presetRange("today", at)).toEqual({ from: key, to: key });
      expect(presetRange("month", at).from).toBe(`${key.slice(0, 8)}01`);
      expect(dayInput(0, at)).toBe(key);
      for (const other of INSTANTS) expect(isSameDay(iso, other)).toBe(key === dayKey(other, zone));
    });

    test.each(DATE_TEXTS)("기간 %s의 조회 범위는 학교의 하루다", (text) => {
      const start = startOfDayUtc(text, zone) as Date;
      const query = auditQuery({ fromDay: text, toDay: text });
      expect(query.from).toBe(start.toISOString());
      expect(dayKey(query.to as string, zone)).toBe(text);
      expect(dayKey(new Date(new Date(query.to as string).getTime() + 1), zone)).not.toBe(text);
      // 달력 날짜 글은 시간대와 상관없다
      expect(dashboardDate(text)).toBe(`${Number(text.slice(5, 7))}/${Number(text.slice(8, 10))}`);
    });
  });
});
