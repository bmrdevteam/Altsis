/**
 * 양식 날짜 칸의 시각 어댑터. 날짜 칸은 「이 날짜가 무슨 요일인가」「지금 이 날짜를 고를 수 있는가」를 여기서만 묻는다.
 * 셈은 i18n/schoolTime.ts의 화면 시각 함수가 한다: 학원이 시간대를 저장했으면 학교 시각(서버 utils/dateRule.js와 같은 답),
 * 저장하지 않았으면 브라우저 시각(전과 같은 셈)이다. 그래서 양식 화면에는 시간대 조건문이 없다.
 *
 * 값의 종류:
 *   - 달력 날짜 글(「2026-12-23」): 요일·이름표·날짜 셈은 시간대와 상관없다 — `dayKeyWeekday`·`dayKeyLabel`·`dayKeysBetween`
 *   - 벽시계 글(「고를 수 있는 시간」의 「HH:mm」): 화면 시각의 순간으로 바꿔 지금과 견준다 — `isOutsideDateWindow`·`selectableDayKeys`
 */
import { intlLocale } from "i18n/format";
import { displayTimeZone, nowParts, screenDayKey, screenInstant } from "i18n/schoolTime";

export type TDateWindow = {
  minDate?: string;
  maxDate?: string;
  availableFrom?: string;
  availableUntil?: string;
  availableFromDays?: number;
  availableUntilDays?: number;
};

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (n: number) => String(n).padStart(2, "0");

/** 날짜 글의 숫자. 꼴이 다르면 null. 그달에 없는 날(2월 30일)은 Date처럼 다음 달로 넘겨 읽는다. */
const partsOf = (key: string) => {
  const match = DAY_KEY.exec(typeof key === "string" ? key : "");
  if (!match || +match[2] < 1 || +match[2] > 12 || +match[3] < 1 || +match[3] > 31) return null;
  return { year: +match[1], month: +match[2], day: +match[3] };
};

/** 그 날짜에서 며칠 옮긴 날을 UTC 칸에 담은 Date(달력 셈 전용). 틀린 글이면 Invalid Date. */
const utcDay = (key: string, shift = 0): Date => {
  const parts = partsOf(key);
  const date = new Date(parts ? 0 : NaN);
  if (parts) date.setUTCFullYear(parts.year, parts.month - 1, parts.day + shift);
  return date;
};
const keyOf = (date: Date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

/** 날짜 칸의 값으로 읽을 수 있는 글인지 */
export const isDayKey = (value: unknown): value is string => typeof value === "string" && partsOf(value) !== null;

/** 달력 날짜의 요일 0(일)~6(토). 틀린 글이면 NaN. */
export const dayKeyWeekday = (key: string): number => utcDay(key).getUTCDay();

/** 달력 날짜를 요일까지 적은 글(「2026. 12. 23. (수)」). */
export const dayKeyLabel = (key: string, locale: string = intlLocale()): string =>
  utcDay(key).toLocaleDateString(locale, { year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", timeZone: "UTC" });

/** 여러 날짜를 늘어놓을 때의 짧은 글(「12. 23. (수)」). 올해(화면 시각)가 아닌 날짜에만 연도를 붙인다. */
export const dayKeyBriefLabel = (key: string, thisYear: number = nowParts().year, locale: string = intlLocale()): string =>
  utcDay(key).toLocaleDateString(locale, {
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    ...(utcDay(key).getUTCFullYear() !== thisYear ? { year: "numeric" as const } : {}),
    timeZone: "UTC",
  });

/** 시작 날부터 끝 날까지의 날짜 글. 어느 쪽이든 틀린 글이면 빈 목록. */
export const dayKeysBetween = (min: string, max: string): string[] => {
  const keys: string[] = [];
  const end = utcDay(max).getTime();
  for (const day = utcDay(min); day.getTime() <= end; day.setUTCDate(day.getUTCDate() + 1)) keys.push(keyOf(day));
  return keys;
};

/** 「고를 수 있는 시간」 제한이 걸렸는지(시작·끝 시각이 둘 다 있을 때만) */
export const hasDateWindow = (v: TDateWindow): boolean => Boolean(v.availableFrom && v.availableUntil);

const clockOf = (text: string | undefined) => {
  const [hour, minute] = String(text).split(":").map(Number);
  return { hour, minute: minute ?? NaN };
};

/** 그 날짜를 고를 수 있는 창의 시작·끝(ms). 화면 시각의 벽시계다. 읽을 수 없으면 NaN. */
const windowOf = (key: string, v: TDateWindow): [number, number] => {
  const day = partsOf(key);
  if (!day) return [NaN, NaN];
  const start = { ...day, day: day.day - (v.availableFromDays ?? 1), ...clockOf(v.availableFrom) };
  const end = { ...day, day: day.day + (v.availableUntilDays ?? 0), ...clockOf(v.availableUntil) };
  return [screenInstant(start).getTime(), screenInstant(end).getTime()];
};

/** 지금이 그 날짜를 고를 수 있는 창 밖인지. 제한이 없거나 창을 읽을 수 없으면 false. */
export const isOutsideDateWindow = (key: string, v: TDateWindow, now: Date = new Date()): boolean => {
  if (!hasDateWindow(v)) return false;
  const [start, end] = windowOf(key, v);
  return now.getTime() < start || now.getTime() > end;
};

/**
 * 지금 고를 수 있는 날짜들(이른 날부터). 시작·끝 날짜(minDate·maxDate) 안에서만 준다.
 * 고를 수 있는 날은 오늘에서 뒤로 끝 날 수+1, 앞으로 시작 날 수+1일 안이다(#2669).
 */
export const selectableDayKeys = (v: TDateWindow, now: Date = new Date()): string[] => {
  if (!hasDateWindow(v)) return [];
  const today = screenDayKey(now);
  const keys: string[] = [];
  for (let offset = -(v.availableUntilDays ?? 0) - 1; offset <= (v.availableFromDays ?? 1) + 1; offset += 1) {
    const key = keyOf(utcDay(today, offset));
    if (v.minDate && key < v.minDate) continue;
    if (v.maxDate && key > v.maxDate) continue;
    const [start, end] = windowOf(key, v);
    if (now.getTime() >= start && now.getTime() <= end) keys.push(key);
  }
  return keys;
};

/** 그 순간의 화면 시각 글(「오전 10:30」) — 임시 저장한 때처럼 시각만 보일 때 */
export const clockLabel = (instant: Date | string | number): string =>
  new Date(instant).toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit", timeZone: displayTimeZone() });

/** 그 순간을 고른 칸만 적은 글(i18n/format.ts에 같은 꼴이 없는 좁은 자리용). 화면 시각으로 적는다. */
export const instantLabel = (instant: Date | string | number, options: Intl.DateTimeFormatOptions): string =>
  new Date(instant).toLocaleString(intlLocale(), { ...options, timeZone: displayTimeZone() });

/** 그 순간의 화면 날짜를 월·일만 적은 글(「12월 23일」「Dec 23」). 좁은 목차 칸에 쓰므로 달 이름은 짧게 적는다(한국어는 긴 꼴과 글자가 같다). */
export const monthDayLabel = (instant: Date | string | number): string =>
  new Date(instant).toLocaleDateString(intlLocale(), { month: "short", day: "numeric", timeZone: displayTimeZone() });
