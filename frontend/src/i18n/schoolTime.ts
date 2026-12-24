/**
 * 학교 시간대. 서버의 backend/src/utils/schoolTime.js와 같은 규칙이다(셈도 같은 꼴로 둔다).
 *
 * 값은 세 종류다.
 *   - 순간(Date·ISO 글): 보여 줄 때만 시간대로 푼다.
 *   - 벽시계 글(「2026-12-30」, 「10:00」): 시간대가 없다. 순간으로 바꿀 때 `wallToUtc`로 학교 시간대를 입힌다.
 *   - Date에 담긴 날짜(UTC 0시 정각으로 저장한 종일 일정·반복 종료일): `dateOnlyKey`로 읽는다.
 *
 * 시간대를 저장한 학원만 화면을 학교 시각으로 고정한다. 저장하지 않은 학원은 `displayTimeZone()`이
 * undefined이고, 화면은 지금처럼 브라우저 시각이다.
 */

export const DEFAULT_TIME_ZONE = "Asia/Seoul";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type ZonedParts = {
  year: number;
  /** 1~12 */
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0(일)~6(토) */
  weekday: number;
};

/** 학원의 시간대 칸 (Academy.timezone) */
export type AcademyTimeSetting = { timezone?: string | null };

/** 시간대마다 포매터를 한 번만 만든다(만드는 값이 크다). */
const formatters = new Map<string, Intl.DateTimeFormat>();
const formatterOf = (zone: string) => {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    });
    formatters.set(zone, formatter);
  }
  return formatter;
};

/** IANA 시간대 이름인지. 「Asia/Seoul」은 되고 「KST」·「+09:00」·빈 글은 안 된다. */
export const isTimeZone = (name: unknown): name is string => {
  if (typeof name !== "string" || !/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(name)) return false;
  if (name !== "UTC" && !name.includes("/")) return false;
  try {
    formatterOf(name);
    return true;
  } catch (err) {
    if (err instanceof RangeError) return false;
    throw err;
  }
};

/** 지금 학원이 명시로 저장한 시간대. 없으면 undefined. I18nSync가 학원 정보를 읽어 넣는다. */
let saved: string | undefined;

/** 로그인한 학원의 설정을 넣는다(없으면 비운다). I18nSync만 부른다. */
export const setSchoolTimeSetting = (academy?: AcademyTimeSetting | null) => {
  const zone = academy?.timezone;
  saved = isTimeZone(zone) ? zone : undefined;
};

/** 학원이 시간대를 명시로 저장했는지. */
export const hasSchoolTimeZone = (): boolean => saved !== undefined;

/** 이 학교의 시간대. 저장하지 않은 학원은 서버와 같이 서울로 푼다. 화면에 그릴 때는 displayTimeZone을 쓴다. */
export const schoolTimeZone = (): string => saved ?? DEFAULT_TIME_ZONE;

/**
 * 화면에 시각을 그릴 때 Intl에 넘길 시간대. 저장한 학원은 그 시간대, 아니면 undefined(= 브라우저 시각, 지금과 같다).
 */
export const displayTimeZone = (): string | undefined => saved;

const toDate = (value: Date | string | number) => (value instanceof Date ? value : new Date(value));

/** 그 순간이 그 시간대에서 몇 년 몇 월 며칠 몇 시인지. 날짜나 시간대가 틀리면 RangeError. */
export const zonedParts = (date: Date | string | number, zone: string = schoolTimeZone()): ZonedParts => {
  const bag: Record<string, string> = {};
  for (const part of formatterOf(zone).formatToParts(toDate(date))) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  const hour = Number(bag.hour);
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour: hour === 24 ? 0 : hour,
    minute: Number(bag.minute),
    second: Number(bag.second),
    weekday: WEEKDAY_INDEX[bag.weekday],
  };
};

const pad = (value: number) => String(value).padStart(2, "0");
const keyOf = (year: number, month: number, day: number) => `${String(year).padStart(4, "0")}-${pad(month)}-${pad(day)}`;

/** 그 순간의 그 시간대 날짜 「YYYY-MM-DD」. */
export const dayKey = (date: Date | string | number, zone: string = schoolTimeZone()): string => {
  const parts = zonedParts(date, zone);
  return keyOf(parts.year, parts.month, parts.day);
};

const offsetMs = (ms: number, zone: string) => {
  const parts = zonedParts(new Date(ms), zone);
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return wall - Math.floor(ms / 1000) * 1000;
};

/** 그 순간 그 시간대가 UTC보다 몇 분 앞서는지(서울 540, 뉴욕 겨울 -300). */
export const offsetMinutes = (date: Date | string | number, zone: string = schoolTimeZone()): number =>
  Math.round(offsetMs(toDate(date).getTime(), zone) / 60000);

/** 시각이 건너뛰는 순간: lo와 hi 사이에서 hi와 같은 오프셋이 시작되는 첫 순간. */
const transitionBetween = (lo: number, hi: number, zone: string) => {
  const after = offsetMs(hi, zone);
  let before = lo;
  let at = hi;
  while (at - before > 1000) {
    const mid = before + Math.floor((at - before) / 2000) * 1000;
    if (offsetMs(mid, zone) === after) at = mid;
    else before = mid;
  }
  return at;
};

type Wall = { year: number; month: number; day: number; hour?: number; minute?: number; second?: number };

/**
 * 벽시계 숫자를 그 시간대의 순간으로. 서머타임으로 없는 시각(02:30)은 다음 유효 시각(03:00)으로,
 * 두 번 오는 시각(01:30)은 앞쪽으로 읽는다.
 */
export const wallPartsToUtc = (
  { year, month, day, hour = 0, minute = 0, second = 0 }: Wall,
  zone: string = schoolTimeZone()
): Date => {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  if (Number.isNaN(guess)) return new Date(NaN);
  // 오프셋은 ±14시간 안이므로 참 순간은 guess의 하루 앞뒤 사이에 있다. 그 양 끝의 오프셋이 후보다.
  const offsets = Array.from(new Set([offsetMs(guess - DAY_MS, zone), offsetMs(guess + DAY_MS, zone)]));
  const candidates = offsets.map((offset) => guess - offset);
  const valid = candidates.filter((ms, index) => offsetMs(ms, zone) === offsets[index]);
  if (valid.length > 0) return new Date(Math.min(...valid));
  return new Date(transitionBetween(Math.min(...candidates), Math.max(...candidates), zone));
};

const parseDateKey = (dateKey: unknown) => {
  const match = DATE_KEY_RE.exec(typeof dateKey === "string" ? dateKey.trim() : "");
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day };
};

/** 날짜 글(「YYYY-MM-DD」)과 시각 글(「HH:mm」)을 그 시간대의 순간으로. 틀린 글이면 null. */
export const wallToUtc = (dateKey: unknown, time: unknown, zone: string = schoolTimeZone()): Date | null => {
  const day = parseDateKey(dateKey);
  const clock = TIME_RE.exec(typeof time === "string" ? time.trim() : "");
  if (!day || !clock) return null;
  return wallPartsToUtc({ ...day, hour: Number(clock[1]), minute: Number(clock[2]) }, zone);
};

/** 달력 날짜 셈. 시간대와 상관없다(UTC 칸으로만 센다). 틀린 글이면 null. */
export const addDays = (dateKey: unknown, days: number): string | null => {
  const day = parseDateKey(dateKey);
  if (!day || !Number.isInteger(days)) return null;
  const moved = new Date(Date.UTC(day.year, day.month - 1, day.day + days));
  return keyOf(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
};

/** 그 날짜의 요일 0(일)~6(토). 틀린 글이면 null. */
export const weekdayOf = (dateKey: unknown): number | null => {
  const day = parseDateKey(dateKey);
  return day ? new Date(Date.UTC(day.year, day.month - 1, day.day)).getUTCDay() : null;
};

/** 그 날짜가 그 시간대에서 시작하는 순간. 틀린 글이면 null. */
export const startOfDayUtc = (dateKey: unknown, zone: string = schoolTimeZone()): Date | null =>
  wallToUtc(dateKey, "00:00", zone);

/** 그 날짜의 마지막 순간(다음 날 시작 1ms 전). 틀린 글이면 null. */
export const endOfDayUtc = (dateKey: unknown, zone: string = schoolTimeZone()): Date | null => {
  const next = startOfDayUtc(addDays(dateKey, 1), zone);
  return next ? new Date(next.getTime() - 1) : null;
};

/**
 * Date에 담긴 「날짜」를 읽는다. UTC 0시 정각이면 날짜만 저장한 값이므로 UTC 날짜로,
 * 아니면 순간이므로 학교 시간대의 날짜로 읽는다.
 */
export const dateOnlyKey = (date: Date | string | number, zone: string = schoolTimeZone()): string => {
  const value = toDate(date);
  return value.getTime() % DAY_MS === 0 ? dayKey(value, "UTC") : dayKey(value, zone);
};

/**
 * 「지금 여기」의 날짜·시각. 학원이 시간대를 저장했으면 학교 시간대, 아니면 브라우저의 현지 시각이다.
 * UTC가 아니다 — 「오늘」을 `toISOString().slice(0, 10)`으로 읽으면 한국 0~9시에 어제가 된다.
 */
export const nowParts = (now: Date | string | number = new Date()): ZonedParts => {
  if (saved !== undefined) return zonedParts(now, saved);
  const local = toDate(now);
  return {
    year: local.getFullYear(),
    month: local.getMonth() + 1,
    day: local.getDate(),
    hour: local.getHours(),
    minute: local.getMinutes(),
    second: local.getSeconds(),
    weekday: local.getDay(),
  };
};

/** 「오늘」 「YYYY-MM-DD」. 학원이 시간대를 저장했으면 학교 시간대의 날짜, 아니면 브라우저의 현지 날짜. */
export const todayKey = (now: Date | string | number = new Date()): string => {
  const parts = nowParts(now);
  return keyOf(parts.year, parts.month, parts.day);
};

const COMMON_TIME_ZONES = [
  "Asia/Seoul", "Asia/Tokyo", "Asia/Shanghai", "Asia/Singapore", "Asia/Manila", "Asia/Bangkok", "Asia/Ho_Chi_Minh",
  "Asia/Jakarta", "Asia/Kolkata", "Asia/Dubai", "Europe/London", "Europe/Paris", "Europe/Berlin", "Africa/Nairobi",
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Vancouver",
  "America/Toronto", "America/Sao_Paulo", "Australia/Sydney", "Pacific/Auckland", "UTC",
];

/** 설정 화면이 고르게 할 시간대 목록. 브라우저가 전체 목록을 주면 그것, 아니면 자주 쓰는 것만. */
export const timeZoneOptions = (): string[] => {
  const all = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone");
  if (!all || all.length === 0) return COMMON_TIME_ZONES;
  const zones = all.filter(isTimeZone);
  return zones.includes("UTC") ? zones : [...zones, "UTC"];
};
