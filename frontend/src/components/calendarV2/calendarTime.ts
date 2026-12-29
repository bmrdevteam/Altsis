/**
 * 캘린더의 시각 어댑터. 캘린더는 「이 순간이 화면 시각으로 며칠 몇 시인가」와 「벽시계 → 순간」을 여기서만 묻는다.
 * 셈은 i18n/schoolTime.ts의 화면 시각 함수가 한다: 학원이 시간대를 저장했으면 학교 시각,
 * 저장하지 않았으면 브라우저 시각(전과 같은 셈)이다. 그래서 캘린더 화면에는 시간대 조건문이 없다.
 *
 * 값의 종류:
 *   - 순간(시각이 있는 일정의 시작·끝, 「지금」): `instantDayKey`·`instantClock`
 *   - Date에 담긴 날짜(종일 일정·학기 기간 — UTC 0시 정각으로 저장): `allDayKey`
 *   - 화면이 만든 벽시계 글(「2026-12-21」, 「2026-12-21 10:00」): `textDayKey`·`wallInstant`
 */
import { withSchoolZone } from "i18n/format";
import {
  addDays,
  displayTimeZone,
  screenClock,
  screenDateOnlyKey,
  screenDayKey,
  screenDayStart,
  screenInstant,
  screenParts,
  screenTextToInstant,
  weekdayOf,
} from "i18n/schoolTime";

/** 그 순간의 화면 날짜 「YYYY-MM-DD」 */
export const instantDayKey = (instant: Date | string): string => screenDayKey(instant);

/** 그 순간의 화면 시각 「HH:mm」 */
export const instantClock = (instant: Date | string): string => screenClock(instant);

/** 오늘(화면 날짜) */
export const todayKey = (now: Date = new Date()): string => screenDayKey(now);

/** 지금이 하루의 몇 시간째인지(주간 보기의 「지금」 선). 14:30이면 14.5 */
export const hoursIntoDay = (now: Date = new Date()): number => {
  const parts = screenParts(now);
  return parts.hour + parts.minute / 60;
};

/** 종일 일정·학기 기간처럼 Date에 담긴 날짜 */
export const allDayKey = (value: Date | string): string => screenDateOnlyKey(value);

const LEADING_DAY_KEY = /^\d{4}-\d{2}-\d{2}/;

/**
 * 화면이 만든 날짜 글(「2026-12-21」, 「2026-12-21 10:00」)의 날짜.
 * 시간대를 저장한 학원은 글자 그대로다(학교 벽시계). 저장하지 않은 학원은 전처럼 Date가 읽은 브라우저 날짜다.
 */
export const textDayKey = (text: string): string => {
  const literal = displayTimeZone() ? LEADING_DAY_KEY.exec(text)?.[0] : undefined;
  return literal ?? screenDateOnlyKey(text);
};

/** 날짜 글의 요일 0(일)~6(토). 틀린 글이면 NaN. */
export const textWeekday = (text: string): number => weekdayOf(textDayKey(text)) ?? NaN;

/** 그 날짜가 화면 시각으로 시작하는 순간 */
export const dayStartInstant = (dayKey: string): Date => screenDayStart(dayKey);

/** 입력한 날짜와 시각(「HH:mm」)의 순간. 틀리면 Invalid Date. */
export const wallInstant = (dayKey: string, time: string): Date => screenTextToInstant(`${dayKey}T${time}`);

/**
 * 일정 창에 보이는 시작·끝 글(「2026-12-21 10:00」). 시각이 있으면 학교 시간대 약어를 붙인다
 * (학원이 시간대를 저장했고 보는 사람의 브라우저 시각이 학교와 다를 때만 — 그 밖에는 글 그대로).
 */
export const wallTextWithZone = (text: string): string => {
  const [day, time] = text.split(" ");
  return time ? withSchoolZone(text, wallInstant(day, time)) : text;
};

/**
 * 종일 일정의 시작·끝을 순간으로 다룰 때의 구간.
 * 시간대를 저장한 학원은 그 날짜들의 학교 시각 하루(시작 날 0시 ~ 끝 날의 마지막 순간)다.
 * 저장하지 않은 학원은 저장된 값 그대로다(전과 같다).
 */
export const allDaySpan = (start: Date, end: Date): { start: Date; end: Date } => {
  if (!displayTimeZone()) return { start, end };
  const nextDay = addDays(allDayKey(end), 1);
  return {
    start: screenDayStart(allDayKey(start)),
    end: new Date((nextDay ? screenDayStart(nextDay) : end).getTime() - 1),
  };
};

/**
 * 하루의 시작에서 며칠 뒤 하루의 시작. 시간대를 저장한 학원은 달력으로 센다(서머타임 날도 맞다).
 * 저장하지 않은 학원은 전처럼 24시간씩 더한다.
 */
export const dayStartAfter = (dayStart: Date, days: number): Date => {
  const later = displayTimeZone() ? addDays(instantDayKey(dayStart), days) : null;
  return later ? screenDayStart(later) : new Date(dayStart.getTime() + days * 24 * 60 * 60 * 1000);
};

/**
 * 두 날짜 사이의 날수(to − from). 시간대를 저장한 학원은 달력 날수다.
 * 저장하지 않은 학원은 전처럼 브라우저 자정 사이의 시간을 24로 나눈다(서머타임이 낀 구간은 1시간만큼 어긋난다).
 */
export const daysApart = (fromKey: string, toKey: string): number =>
  (displayTimeZone()
    ? Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)
    : screenDayStart(toKey).getTime() - screenDayStart(fromKey).getTime()) /
  (24 * 60 * 60 * 1000);

type Day = { yyyy: number; mm: number; dd: number };
export type ViewMode = "day" | "week" | "month";

const startOf = (day: Day) => screenInstant({ year: day.yyyy, month: day.mm, day: day.dd });
const endOf = (day: Day) =>
  screenInstant({ year: day.yyyy, month: day.mm, day: day.dd, hour: 23, minute: 59, second: 59 }, 999);

/** 화면에 보이는 범위(일·주·월). weekEnd는 주 보기의 마지막 날. */
export const visibleRange = (target: Day, mode: ViewMode, weekEnd: Day): { start: string; end: string } => {
  const first = mode === "month" ? { ...target, dd: 1 } : target;
  const last = mode === "month" ? { yyyy: target.yyyy, mm: target.mm + 1, dd: 0 } : mode === "week" ? weekEnd : target;
  return { start: startOf(first).toISOString(), end: endOf(last).toISOString() };
};

/** 서버에서 읽어 둘 범위: 일·월 보기는 앞뒤 한 달, 주 보기는 앞 5주·뒤 6주(넘길 때 다시 읽지 않게). */
export const queryRange = (target: Day, mode: ViewMode, week: { from: Day; to: Day }): { start: Date; end: Date } =>
  mode === "week"
    ? { start: startOf(week.from), end: startOf(week.to) }
    : {
        start: startOf({ yyyy: target.yyyy, mm: target.mm - 1, dd: 1 }),
        end: startOf({ yyyy: target.yyyy, mm: target.mm + 2, dd: 0 }),
      };
