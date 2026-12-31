/**
 * 일정 목록(GET /calendar-events)의 조회 기간을 읽는다. 반복 일정은 기간 안의 날마다 회차를 만들므로 기간에 상한을 둔다.
 * 캘린더 화면은 한 번에 석 달까지 읽는다(frontend components/calendarV2/calendarTime.ts queryRange).
 */
import { FIELD_INVALID } from "../messages/index.js";

/** 한 번에 읽을 수 있는 기간. 윤년 한 해가 들어간다. */
export const MAX_QUERY_DAYS = 366;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * @param {string} startDate ISO 8601
 * @param {string} endDate ISO 8601
 * @returns {{ ok: true, start: Date, end: Date } | { ok: false, message: string }}
 */
export const parseQueryRange = (startDate, endDate) => {
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return { ok: false, message: FIELD_INVALID("startDate") };
  const end = new Date(endDate);
  if (Number.isNaN(end.getTime()) || end.getTime() - start.getTime() > MAX_QUERY_DAYS * DAY_MS) {
    return { ok: false, message: FIELD_INVALID("endDate") };
  }
  return { ok: true, start, end };
};
