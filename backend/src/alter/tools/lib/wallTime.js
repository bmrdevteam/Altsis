/**
 * 모델이 적은 한국 시간 날짜·시각을 저장용 Date로 바꾼다.
 * 종일 일정은 캘린더 화면처럼 그 날짜의 UTC 자정으로 둔다.
 */

import { DEFAULT_TIMEZONE } from "../../core/limits.js";
import { zonedWallTimeToUtc } from "../../core/time.js";

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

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

export const seoulLabel = (value) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeZone: DEFAULT_TIMEZONE,
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(value);

/**
 * 카드에 저장될 메모를 전부 보여 준다. 보이지 않는 내용이 저장되지 않게 한다.
 * 카드 요약은 300자에서 잘리므로 메모 길이를 그 안에 들어가게 묶는다(제목 100자 + 날짜 문구).
 */
export const MEMO_MAX = 120;

export const memoNote = (memo) => {
  const text = String(memo || "").trim();
  return text ? ` 메모: ${text}` : "";
};

const pad = (n) => String(n).padStart(2, "0");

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

/** 종일 일정은 UTC 자정에 두므로 날짜도 UTC로 읽는다. */
export const allDayParts = (value) =>
  `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
