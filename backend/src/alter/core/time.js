/**
 * 시간대 셈의 본체. 「어느 시간대의 몇 시인가」를 서버의 시간대(process.env.TZ)와 상관없이 셈한다.
 * 프런트의 frontend/src/i18n/schoolTime.ts와 같은 규칙이다(없는 시각은 다음 유효 시각, 겹치는 시각은 앞쪽).
 *
 * 셈은 여기 한 벌뿐이다. core는 바깥을 가져올 수 없어(lint:deps core-depends-on-nothing) 본체를 여기에 두고,
 * Alter 밖의 코드는 `utils/schoolTime.js`가 다시 내보낸 같은 함수를 쓴다(학원 칸을 읽는 일은 그쪽에 있다).
 */
import { AlterError } from "./errors.js";
import { DEFAULT_TIMEZONE } from "./limits.js";

/** 시간대를 저장하지 않은 학원의 시간대. */
export const DEFAULT_TIME_ZONE = DEFAULT_TIMEZONE;

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** 시간대마다 포매터를 한 번만 만든다(만드는 값이 크다). */
const formatters = new Map();
const formatterOf = (zone) => {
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

/**
 * IANA 시간대 이름인지. 「Asia/Seoul」은 되고 「KST」·「+09:00」·빈 글은 안 된다(저장 값은 지역 이름만 받는다).
 * @param {unknown} name
 * @returns {boolean}
 */
export const isTimeZone = (name) => {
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

const toDate = (value) => (value instanceof Date ? value : new Date(value));

/**
 * 그 순간이 그 시간대에서 몇 년 몇 월 며칠 몇 시인지.
 * @param {Date|string|number} date
 * @param {string} [zone]
 * @returns {{ year: number, month: number, day: number, hour: number, minute: number, second: number, weekday: number }}
 *   month는 1~12, weekday는 0(일)~6(토)
 * @throws {RangeError} 날짜나 시간대가 틀렸을 때
 */
export const zonedParts = (date, zone = DEFAULT_TIME_ZONE) => {
  const ms = toDate(date).getTime();
  // 흔한 범위는 기억해 둔 오프셋으로 셈한다(Intl과 같은 값). 그 밖(옛 지방시 등)과 틀린 값은 Intl에 맡긴다.
  if (!(ms >= FAST_FROM_MS && ms < FAST_TO_MS)) return measureParts(date, zone);
  const wall = new Date(Math.floor(ms / 1000) * 1000 + offsetMs(ms, zone));
  return {
    year: wall.getUTCFullYear(),
    month: wall.getUTCMonth() + 1,
    day: wall.getUTCDate(),
    hour: wall.getUTCHours(),
    minute: wall.getUTCMinutes(),
    second: wall.getUTCSeconds(),
    weekday: wall.getUTCDay(),
  };
};

const FAST_FROM_MS = Date.UTC(1900, 0, 1);
const FAST_TO_MS = Date.UTC(2200, 0, 1);

const measureParts = (date, zone) => {
  const bag = {};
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

const pad = (value) => String(value).padStart(2, "0");
const keyOf = (year, month, day) => `${String(year).padStart(4, "0")}-${pad(month)}-${pad(day)}`;

/** 그 순간의 그 시간대 날짜 「YYYY-MM-DD」. */
export const dayKey = (date, zone = DEFAULT_TIME_ZONE) => {
  const parts = zonedParts(date, zone);
  return keyOf(parts.year, parts.month, parts.day);
};

const measureOffsetMs = (ms, zone) => {
  const parts = measureParts(new Date(ms), zone);
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return wall - Math.floor(ms / 1000) * 1000;
};

/**
 * 오프셋 캐시. Intl로 재는 값이 비싸(반복 일정 한 회차에 여러 번) UTC 하루의 양 끝 오프셋을 기억해 둔다.
 * 양 끝이 같으면 그 하루는 오프셋이 그대로이므로 기억한 값을 쓰고, 다르면(시각이 바뀌는 날) 그 순간을 직접 잰다.
 * 시간대를 가리지 않는 같은 규칙이다(서울만의 지름길이 아니다).
 */
const OFFSET_CACHE_LIMIT = 20000;
const dayEdgeOffsets = new Map();
const dayEdgeOffset = (dayIndex, zone) => {
  let edges = dayEdgeOffsets.get(zone);
  if (!edges) dayEdgeOffsets.set(zone, (edges = new Map()));
  let offset = edges.get(dayIndex);
  if (offset === undefined) {
    offset = measureOffsetMs(dayIndex * DAY_MS, zone);
    if (edges.size >= OFFSET_CACHE_LIMIT) edges.clear();
    edges.set(dayIndex, offset);
  }
  return offset;
};

const offsetMs = (ms, zone) => {
  const dayIndex = Math.floor(ms / DAY_MS);
  if (!Number.isFinite(dayIndex) || Math.abs(dayIndex) > 99000000) return measureOffsetMs(ms, zone);
  const before = dayEdgeOffset(dayIndex, zone);
  return before === dayEdgeOffset(dayIndex + 1, zone) ? before : measureOffsetMs(ms, zone);
};

/** 그 순간 그 시간대가 UTC보다 몇 분 앞서는지(서울 540, 뉴욕 겨울 -300). */
export const offsetMinutes = (date, zone = DEFAULT_TIME_ZONE) =>
  Math.round(offsetMs(toDate(date).getTime(), zone) / 60000);

/** 시각이 건너뛰는 순간: lo와 hi 사이에서 hi와 같은 오프셋이 시작되는 첫 순간. */
const transitionBetween = (lo, hi, zone) => {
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

/**
 * 벽시계 숫자를 그 시간대의 순간으로. 서머타임으로 없는 시각(02:30)은 다음 유효 시각(03:00)으로,
 * 두 번 오는 시각(01:30)은 앞쪽으로 읽는다.
 * @param {{ year: number, month: number, day: number, hour?: number, minute?: number, second?: number }} wall month는 1~12
 * @param {string} [zone]
 * @returns {Date}
 */
export const wallPartsToUtc = ({ year, month, day, hour = 0, minute = 0, second = 0 }, zone = DEFAULT_TIME_ZONE) => {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  if (Number.isNaN(guess)) return new Date(NaN);
  // 오프셋은 ±14시간 안이므로 참 순간은 guess의 하루 앞뒤 사이에 있다. 그 양 끝의 오프셋이 후보다.
  const dayBefore = offsetMs(guess - DAY_MS, zone);
  const dayAfter = offsetMs(guess + DAY_MS, zone);
  // 흔한 경우(앞뒤 하루의 오프셋이 같고 그 오프셋이 맞음)는 바로 답한다. 아래 일반 셈과 같은 값이다.
  if (dayBefore === dayAfter && offsetMs(guess - dayBefore, zone) === dayBefore) return new Date(guess - dayBefore);
  const offsets = [...new Set([dayBefore, dayAfter])];
  const candidates = offsets.map((offset) => guess - offset);
  const valid = candidates.filter((ms, index) => offsetMs(ms, zone) === offsets[index]);
  if (valid.length > 0) return new Date(Math.min(...valid));
  return new Date(transitionBetween(Math.min(...candidates), Math.max(...candidates), zone));
};

/**
 * 그 순간의 학교 벽시계를 UTC 칸에 담은 Date(셈 전용 — 저장하거나 내보내지 않는다).
 * 「매주 같은 시각」처럼 벽시계 위에서 날·달을 더할 때 `getUTC*`·`setUTC*`로 셈하고 `fromWallClock`으로 되돌린다.
 * @param {Date|string|number} date
 * @param {string} [zone]
 * @returns {Date}
 */
export const wallClock = (date, zone = DEFAULT_TIME_ZONE) => {
  const ms = toDate(date).getTime();
  return new Date(ms + offsetMs(ms, zone));
};

/**
 * `wallClock`의 반대: UTC 칸에 담은 벽시계를 그 시간대의 순간으로(없는 시각은 다음 유효 시각, 겹치는 시각은 앞쪽).
 * @param {Date} wall
 * @param {string} [zone]
 * @returns {Date}
 */
export const fromWallClock = (wall, zone = DEFAULT_TIME_ZONE) => {
  const parts = { year: wall.getUTCFullYear(), month: wall.getUTCMonth() + 1, day: wall.getUTCDate(), hour: wall.getUTCHours(), minute: wall.getUTCMinutes(), second: wall.getUTCSeconds() };
  return new Date(wallPartsToUtc(parts, zone).getTime() + wall.getUTCMilliseconds());
};

const parseDateKey = (dateKey) => {
  const match = DATE_KEY_RE.exec(typeof dateKey === "string" ? dateKey.trim() : "");
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day };
};

/**
 * 날짜 글과 시각 글을 그 시간대의 순간으로. 틀린 글이면 null.
 * @param {string} dateKey 「YYYY-MM-DD」
 * @param {string} time 「HH:mm」
 * @param {string} [zone]
 * @returns {Date|null}
 */
export const wallToUtc = (dateKey, time, zone = DEFAULT_TIME_ZONE) => {
  const day = parseDateKey(dateKey);
  const clock = TIME_RE.exec(typeof time === "string" ? time.trim() : "");
  if (!day || !clock) return null;
  return wallPartsToUtc({ ...day, hour: Number(clock[1]), minute: Number(clock[2]) }, zone);
};

/**
 * 달력 날짜 셈. 시간대와 상관없다(UTC 칸으로만 센다). 틀린 글이면 null.
 * @param {string} dateKey 「YYYY-MM-DD」
 * @param {number} days
 * @returns {string|null}
 */
export const addDays = (dateKey, days) => {
  const day = parseDateKey(dateKey);
  if (!day || !Number.isInteger(days)) return null;
  const moved = new Date(Date.UTC(day.year, day.month - 1, day.day + days));
  return keyOf(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
};

/** 그 날짜의 요일 0(일)~6(토). 틀린 글이면 null. */
export const weekdayOf = (dateKey) => {
  const day = parseDateKey(dateKey);
  return day ? new Date(Date.UTC(day.year, day.month - 1, day.day)).getUTCDay() : null;
};

/** 그 날짜가 그 시간대에서 시작하는 순간. 틀린 글이면 null. */
export const startOfDayUtc = (dateKey, zone = DEFAULT_TIME_ZONE) => wallToUtc(dateKey, "00:00", zone);

/** 그 날짜의 마지막 순간(다음 날 시작 1ms 전). 틀린 글이면 null. */
export const endOfDayUtc = (dateKey, zone = DEFAULT_TIME_ZONE) => {
  const next = startOfDayUtc(addDays(dateKey, 1), zone);
  return next ? new Date(next.getTime() - 1) : null;
};

/**
 * Date에 담긴 「날짜」를 읽는다. UTC 0시 정각이면 날짜만 저장한 값이므로 UTC 날짜로,
 * 아니면 순간이므로 학교 시간대의 날짜로 읽는다.
 * @param {Date|string|number} date
 * @param {string} [zone]
 * @returns {string} 「YYYY-MM-DD」
 */
export const dateOnlyKey = (date, zone = DEFAULT_TIME_ZONE) => {
  const value = toDate(date);
  return value.getTime() % DAY_MS === 0 ? dayKey(value, "UTC") : dayKey(value, zone);
};
/** Alter가 쓰던 이름: `{ year, month, day, hour, minute, timeZone }` 한 묶음을 그 시간대의 순간으로. */
export const zonedWallTimeToUtc = ({ timeZone, ...wall }) => wallPartsToUtc(wall, timeZone);

/**
 * 루틴이 받은 시간대 글. 비면 기본 시간대, 모르는 이름이면 400.
 * @param {unknown} value
 * @param {string} [fallback] 빈 값일 때 쓸 시간대(새 루틴은 학원 시간대)
 */
export const normalizeTimezone = (value, fallback = DEFAULT_TIME_ZONE) => {
  const zone = String(value || "").trim() || fallback;
  try {
    zonedParts(new Date(), zone);
  } catch {
    throw new AlterError("INVALID_INPUT", 400, "시간대를 확인할 수 없습니다.");
  }
  return zone;
};

/** 서울 날짜 「YYYY-MM-DD」. 플랫폼 단위로 세는 하루(루틴 실행 수 등)의 열쇠다 — 학교 날짜는 `dayKey(at, zone)`. */
export const seoulDay = (date) => dayKey(date, DEFAULT_TIME_ZONE);

/** Alter 문맥(ctx)의 학교 시간대. 문맥을 만드는 자리가 싣고, 싣지 않은 문맥(시험·옛 호출)은 서울이다. */
export const zoneOf = (ctx) => ctx?.timeZone || DEFAULT_TIME_ZONE;

const WALL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
/**
 * 시간대 없는 벽시계 글(날짜·시각 칸 값 「2026-12-30T10:00」)을 그 시간대의 시각으로. 시간대가 붙은 글은 그대로 읽는다.
 * 설정 화면이 브라우저 시간대로 바꿔 보내 예약 시각이 시간대만큼 어긋났다(#2649).
 */
export const wallTextToUtc = (value, timeZone) => {
  const wall = WALL_RE.exec(String(value || "").trim());
  if (!wall) return new Date(value);
  const [, year, month, day, hour, minute] = wall.map(Number);
  return zonedWallTimeToUtc({ year, month, day, hour, minute, timeZone });
};

const KOREA_TIME = "한국 시간";
/**
 * 모델에 가는 글(프롬프트·도구 안내)의 「한국 시간」을 그 학교 시간대를 가리키는 말로 바꾼 판.
 * 서울(= 시간대를 저장하지 않은 학원)은 받은 글을 그대로 돌려준다 — 글자가 하나라도 바뀌면 프롬프트 캐시가 깨진다.
 * 바꾼 판을 만드는 곳은 여기 하나다(글을 따로 복사해 두지 않는다).
 */
export const inZoneWords = (text, zone = DEFAULT_TIME_ZONE) =>
  zone === DEFAULT_TIME_ZONE ? text : String(text).replaceAll(KOREA_TIME, `학교 시간(${zone})`);
