/**
 * 모델이 적은 학교 시각(날짜·시각 글)을 저장용 Date로 바꾸고, 저장된 시각을 학교 시각 글로 되돌린다.
 * 종일 일정은 캘린더 화면처럼 그 날짜의 UTC 자정으로 둔다.
 *
 * 시간대는 맨 끝 인자 `at`으로 받는다: 도구 문맥(ctx — `ctx.timeZone`을 읽는다)이나 시간대 이름. 주지 않으면 서울이다
 * (시간대를 저장하지 않은 학원과 같은 값). `seoul*` 이름은 서울 고정이던 때의 것으로, 같은 함수를 가리킨다.
 */

import { DEFAULT_TIME_ZONE, inZoneWords, wallPartsToUtc, zonedParts, zoneOf } from "../../core/time.js";

/** 맨 끝 인자를 시간대 이름으로: 이름이면 그대로, 문맥이면 그 학교 시간대, 없으면 서울. */
export const zoneFrom = (at) => (typeof at === "string" && at ? at : zoneOf(at));
/** 일정을 읽는 함수에 넘기는 선택 칸. 서울이면 빈 묶음이라 호출이 전과 같다(읽는 쪽 기본이 서울). */
export const zoneOpt = (at) => (zoneFrom(at) === DEFAULT_TIME_ZONE ? {} : { timeZone: zoneFrom(at) });

const DAY_MS = 24 * 60 * 60 * 1000;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** 시각까지 적힌 값: 날짜, 시:분, (초), (Z나 +09:00 같은 시간대). */
const STAMP_RE =
  /^(\d{4}-\d{2}-\d{2})[ T]((?:[01]\d|2[0-3]):[0-5]\d)(:[0-5]\d(?:\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?$/i;

const dateParts = (date) => {
  const [year, month, day] = String(date).split("-").map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
};

/** "2026-12-09", "15:30" → 학교 시각 15:30의 Date. 없는 날짜면 null. */
export const wallDateTime = (date, time, at) => {
  const parts = dateParts(date);
  if (!parts) return null;
  const [hour, minute] = String(time).split(":").map(Number);
  return wallPartsToUtc({ ...parts, hour, minute }, zoneFrom(at));
};
export const seoulDateTime = wallDateTime;

/** 달력 날짜에 며칠을 더한다(시간대와 무관). */
const shiftDay = (date, days) => {
  const { year, month, day } = dateParts(date);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

export const allDayDate = (date) => {
  const parts = dateParts(date);
  if (!parts) return null;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
};

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** "2026년 12월 15일 (화)". 해를 적어, 해를 잘못 계산한 일정이 카드에서 드러나게 한다. */
const koreanDay = (year, month, day) =>
  `${year}년 ${month}월 ${day}일 (${WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]})`;

/** 저장된 시각 → 학교 시각 "2026년 12월 15일 (화) 10:00". 확인 카드와 결과 문구에 쓴다. */
export const wallLabel = (value, at) => {
  const { date, time } = wallParts(value, at);
  const [year, month, day] = date.split("-").map(Number);
  return `${koreanDay(year, month, day)} ${time}`;
};
export const seoulLabel = wallLabel;

/** 종일 일정의 날짜(UTC 자정 Date) → "2026년 12월 16일 (수)". 시각이 있는 일정과 같은 모양으로 적는다. */
export const allDayLabel = (value, at) => {
  const [y, m, d] = allDayParts(value, at).split("-").map(Number);
  return koreanDay(y, m, d);
};

/**
 * 카드에 저장될 메모를 전부 보여 준다. 보이지 않는 내용이 저장되지 않게 한다.
 * 카드 요약은 300자에서 잘리므로 메모 길이를 그 안에 들어가게 묶는다(제목 100자 + 날짜 문구).
 */
export const MEMO_MAX = 120;

export const memoNote = (memo) => {
  const text = String(memo || "").trim();
  // 메모 뒤에 다른 문장(겹침·학교 일정)이 이어지므로 문장을 닫아 둔다. 안 닫으면 "메모: 방과 후 이 시간에…"처럼 이어 읽힌다.
  return text ? ` 메모: ${text}${/[.!?。]$/.test(text) ? "" : "."}` : "";
};

const two = (n) => String(n).padStart(2, "0");

/**
 * 저장된 Date → 학교 시각 날짜("YYYY-MM-DD")와 시각("HH:mm").
 * 값은 Intl이 읽던 그대로 읽는다(Date·밀리초 수. 없으면 지금, 날짜 글은 RangeError) — 서울 고정이던 때와 같은 결과다.
 */
export const wallParts = (value, at) => {
  const ms = value === undefined ? Date.now() : Number(value);
  if (Number.isNaN(ms)) throw new RangeError("Invalid time value");
  const p = zonedParts(ms, zoneFrom(at));
  return { date: `${String(p.year).padStart(4, "0")}-${two(p.month)}-${two(p.day)}`, time: `${two(p.hour)}:${two(p.minute)}` };
};
export const seoulParts = wallParts;

/**
 * 종일 일정의 날짜. 캘린더 화면(calendarV2 DateItem)이 한국 시간 날짜로 칸을 그리므로 Alter도 한국 시간 날짜로 읽는다.
 * 캘린더·Alter가 만드는 종일 일정은 UTC 자정이라 어느 쪽으로 읽어도 같은 날이다. 다른 경로로 저장돼 끝이 UTC 15시 뒤인
 * 일정(예: 그날 23:59:59Z)은 UTC로 읽으면 화면보다 하루 앞서 끝났다(#901: 화면은 기말고사 12/16~12/19, Alter는 12/16~12/18).
 */
export const allDayParts = (value, at) => {
  const zone = zoneFrom(at);
  // UTC 0시 정각이면 날짜만 담은 값이라 UTC 날짜로 읽는다(서울에서는 어차피 같은 날이다). 그 밖은 학교 시각의 날짜.
  return zone !== DEFAULT_TIME_ZONE && Number(value) % DAY_MS === 0 ? wallParts(value, "UTC").date : wallParts(value, zone).date;
};

/** 기간을 읽지 못했을 때 모델에게 돌려줄 말. 다시 부를 때 맞는 모양을 알려 준다. */
export const RANGE_ERROR =
  "날짜가 올바르지 않습니다. start와 end는 YYYY-MM-DD(한국 시간)로 적고, end는 start와 같거나 뒤여야 합니다.";
/** 그 학교의 시간대 말로 적은 같은 안내(서울은 글자 그대로). */
export const rangeError = (at) => inZoneWords(RANGE_ERROR, zoneFrom(at));

/**
 * 조회 기간의 한쪽 끝. 서버가 어느 시간대에서 돌든 같은 값을 낸다.
 * - 날짜만: 학교 시각 그날 0시(start) 또는 그날의 마지막 순간(end)
 * - 시간대 없는 시각: 학교 시각으로 읽는다(초는 버린다)
 * - 시간대가 붙은 시각: 적힌 그대로
 * 그 밖의 모양은 서버 시간대에 따라 달리 읽히므로 받지 않는다.
 * @param {string} value
 * @param {"start"|"end"} edge
 * @param {object|string} [at] 도구 문맥이나 시간대 이름
 * @returns {Date|null}
 */
export const wallRangeEdge = (value, edge, at) => {
  const text = String(value || "").trim();
  if (!text || text.length > 40) return null;
  if (DATE_RE.test(text)) {
    const day = wallDateTime(text, "00:00", at);
    if (!day) return null;
    // 그날의 마지막 순간은 「다음 날 시작 1ms 전」이다(서머타임으로 하루가 23·25시간인 날도 맞다. 서울은 늘 24시간).
    return edge === "end" ? new Date(wallDateTime(shiftDay(text, 1), "00:00", at).getTime() - 1) : day;
  }
  const stamp = text.match(STAMP_RE);
  if (!stamp) return null;
  const [, day, time, seconds = "", zone] = stamp;
  const wall = wallDateTime(day, time, at);
  // 2월 30일처럼 없는 날짜는 Date가 다음 달로 넘겨 읽으므로 먼저 거른다.
  if (!wall) return null;
  if (!zone) return wall;
  const offset = zone.toUpperCase().replace(/^([+-]\d{2})(\d{2})$/, "$1:$2");
  const date = new Date(`${day}T${time}${seconds || ":00"}${offset}`);
  return Number.isNaN(date.getTime()) ? null : date;
};
export const seoulRangeEdge = wallRangeEdge;

/**
 * 저장된 시각을 모델이 읽을 글로. 학교 시각 "YYYY-MM-DD HH:mm", 종일 일정은 날짜만.
 * 일정을 고치는 도구가 받는 형식과 같다.
 * @param {Date|string} value
 * @param {boolean} [allDay]
 * @param {object|string} [at] 도구 문맥이나 시간대 이름
 * @returns {string|undefined}
 */
export const wallStamp = (value, allDay = false, at = undefined) => {
  if (value == null || value === "") return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  if (allDay) return allDayParts(date, at);
  const { date: day, time } = wallParts(date, at);
  return `${day} ${time}`;
};
export const seoulStamp = wallStamp;

/**
 * 읽은 기간 「2026-12-21~2026-12-25」(하루면 날짜 하나). 빈 결과에 붙여, 다른 기간을 읽고 「없음」이라 답한 것을
 * 모델과 측정 기록이 알아보게 한다(2026-12-17 하루 정리 측정 db-week: 그 주 일정이 있는데 두 도구 모두 「없음」).
 */
export const readRangeLabel = (start, end, at) => {
  const from = wallParts(start, at).date;
  const to = wallParts(end, at).date;
  return from === to ? from : `${from}~${to}`;
};
