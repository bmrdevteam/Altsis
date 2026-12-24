/**
 * 시간표 칸(요일 + 「HH:mm」)을 학기 기간의 첫 회차 시각으로 바꾼다(시간표 → 캘린더 동기화).
 * 컨트롤러가 서버 시간대의 getDay·setHours로 셈하던 것을 학교 시간대로 옮겼다. 서울에서는 같은 시각이 나온다.
 */
import { DEFAULT_TIME_ZONE, addDays, dateOnlyKey, wallPartsToUtc, weekdayOf } from "../utils/schoolTime.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** 「HH:mm」의 숫자. 분이 없으면 틀린 시각이다(예전 setHours와 같게 Invalid Date가 된다). */
const clockOf = (time) => {
  const [hour, minute] = time.split(":").map(Number);
  return { hour, minute: minute ?? NaN };
};

/**
 * 기간 시작일부터 그 요일이 처음 오는 날의 시작·끝 시각.
 * 학기 기간은 날짜 글(「YYYY-MM-DD」)이라 Date로는 UTC 0시 정각이다 — 날짜는 `dateOnlyKey`로 읽는다.
 * @param {{ periodStart: Date, periodEnd: Date, weekday: number|null|undefined, start: string, end: string }} block
 *   weekday는 0(일)~6(토), start·end는 「HH:mm」
 * @param {string} [zone] 학교 시간대
 * @returns {{ start: Date, end: Date } | null} 요일이 없거나 첫 회차가 기간 끝보다 늦으면 null
 */
export const firstWeeklyBlockSpan = ({ periodStart, periodEnd, weekday, start, end }, zone = DEFAULT_TIME_ZONE) => {
  if (weekday === undefined || weekday === null) return null;
  const startKey = dateOnlyKey(periodStart, zone);
  const diff = (weekday - weekdayOf(startKey) + 7) % 7;
  if (periodStart.getTime() + diff * DAY_MS > periodEnd.getTime()) return null;
  const [year, month, day] = addDays(startKey, diff).split("-").map(Number);
  return {
    start: wallPartsToUtc({ year, month, day, ...clockOf(start) }, zone),
    end: wallPartsToUtc({ year, month, day, ...clockOf(end) }, zone),
  };
};
