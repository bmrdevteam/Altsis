/**
 * 모델이 적은 한국 시간 날짜·시각을 저장용 Date로 바꾸고, 저장된 시각을 한국 시간 글로 되돌린다.
 * 종일 일정은 캘린더 화면처럼 그 날짜의 UTC 자정으로 둔다.
 */

import { DEFAULT_TIMEZONE } from "../../core/limits.js";
import { zonedWallTimeToUtc } from "../../core/time.js";

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const DAY_MS = 24 * 60 * 60 * 1000;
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

/** "2026-12-09", "15:30" → 한국 시간 15:30의 Date. 없는 날짜면 null. */
export const seoulDateTime = (date, time) => {
  const parts = dateParts(date);
  if (!parts) return null;
  const [hour, minute] = String(time).split(":").map(Number);
  return zonedWallTimeToUtc({ ...parts, hour, minute, timeZone: DEFAULT_TIMEZONE });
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

/** 저장된 시각 → 한국 시간 "2026년 12월 15일 (화) 10:00". 확인 카드와 결과 문구에 쓴다. */
export const seoulLabel = (value) => {
  const { date, time } = seoulParts(value);
  const [year, month, day] = date.split("-").map(Number);
  return `${koreanDay(year, month, day)} ${time}`;
};

/** 종일 일정의 날짜(UTC 자정 Date) → "2026년 12월 16일 (수)". 시각이 있는 일정과 같은 모양으로 적는다. */
export const allDayLabel = (value) => {
  const [y, m, d] = allDayParts(value).split("-").map(Number);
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

/** 저장된 Date → 한국 시간 날짜("YYYY-MM-DD")와 시각("HH:mm"). */
export const seoulParts = (value) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: DEFAULT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(value)
      .map((row) => [row.type, row.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
};

/**
 * 종일 일정의 날짜. 캘린더 화면(calendarV2 DateItem)이 한국 시간 날짜로 칸을 그리므로 Alter도 한국 시간 날짜로 읽는다.
 * 캘린더·Alter가 만드는 종일 일정은 UTC 자정이라 어느 쪽으로 읽어도 같은 날이다. 다른 경로로 저장돼 끝이 UTC 15시 뒤인
 * 일정(예: 그날 23:59:59Z)은 UTC로 읽으면 화면보다 하루 앞서 끝났다(#901: 화면은 기말고사 12/16~12/19, Alter는 12/16~12/18).
 */
export const allDayParts = (value) => seoulParts(value).date;

/** 기간을 읽지 못했을 때 모델에게 돌려줄 말. 다시 부를 때 맞는 모양을 알려 준다. */
export const RANGE_ERROR =
  "날짜가 올바르지 않습니다. start와 end는 YYYY-MM-DD(한국 시간)로 적고, end는 start와 같거나 뒤여야 합니다.";

/**
 * 조회 기간의 한쪽 끝. 서버가 어느 시간대에서 돌든 같은 값을 낸다.
 * - 날짜만: 한국 시간 그날 0시(start) 또는 그날의 마지막 순간(end)
 * - 시간대 없는 시각: 한국 시간으로 읽는다(초는 버린다)
 * - 시간대가 붙은 시각: 적힌 그대로
 * 그 밖의 모양은 서버 시간대에 따라 달리 읽히므로 받지 않는다.
 * @param {string} value
 * @param {"start"|"end"} edge
 * @returns {Date|null}
 */
export const seoulRangeEdge = (value, edge) => {
  const text = String(value || "").trim();
  if (!text || text.length > 40) return null;
  if (DATE_RE.test(text)) {
    const day = seoulDateTime(text, "00:00");
    if (!day) return null;
    return edge === "end" ? new Date(day.getTime() + DAY_MS - 1) : day;
  }
  const stamp = text.match(STAMP_RE);
  if (!stamp) return null;
  const [, day, time, seconds = "", zone] = stamp;
  const wall = seoulDateTime(day, time);
  // 2월 30일처럼 없는 날짜는 Date가 다음 달로 넘겨 읽으므로 먼저 거른다.
  if (!wall) return null;
  if (!zone) return wall;
  const offset = zone.toUpperCase().replace(/^([+-]\d{2})(\d{2})$/, "$1:$2");
  const date = new Date(`${day}T${time}${seconds || ":00"}${offset}`);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * 저장된 시각을 모델이 읽을 글로. 한국 시간 "YYYY-MM-DD HH:mm", 종일 일정은 날짜만.
 * 일정을 고치는 도구가 받는 형식과 같다.
 * @param {Date|string} value
 * @param {boolean} [allDay]
 * @returns {string|undefined}
 */
export const seoulStamp = (value, allDay = false) => {
  if (value == null || value === "") return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  if (allDay) return allDayParts(date);
  const { date: day, time } = seoulParts(date);
  return `${day} ${time}`;
};

/**
 * 읽은 기간 「2026-12-21~2026-12-25」(하루면 날짜 하나). 빈 결과에 붙여, 다른 기간을 읽고 「없음」이라 답한 것을
 * 모델과 측정 기록이 알아보게 한다(2026-12-17 하루 정리 측정 db-week: 그 주 일정이 있는데 두 도구 모두 「없음」).
 */
export const readRangeLabel = (start, end) => {
  const from = seoulParts(start).date;
  const to = seoulParts(end).date;
  return from === to ? from : `${from}~${to}`;
};
