/**
 * 반복 일정을 기간 안의 회차로 펼친다. 캘린더 화면 API(controllers/calendarEvents.js find)와
 * Alter의 일정 도구가 이 함수 하나를 쓴다.
 *
 * 2026-12-12: Alter는 따로 펼치는 함수를 두고 매주 반복의 요일 목록(recurrence.days)을 보지 않아,
 * "매주 월·수" 일정이 월요일만 보였다. 같은 일정을 두 곳이 다르게 펼치면 화면과 Alter 답이 갈라지므로 하나로 모은다.
 *
 * 화면 API는 서버 시간대(Asia/Seoul, backend/Dockerfile)의 setHours·getDay로 셈했다. 여기서는 한국 시간(+9, 서머타임 없음)을
 * 직접 써서 서버 시간대와 무관하게 같은 값을 낸다. 운영 서버에서는 예전 계산과 같은 회차가 나온다.
 */

const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 저장된 Date → 한국 벽시계 시각을 UTC 필드로 담은 Date(셈 전용). */
const toWall = (date) => new Date(date.getTime() + SEOUL_OFFSET_MS);
const fromWall = (wall) => new Date(wall.getTime() - SEOUL_OFFSET_MS);

/** 한국 시간 그날 0시(셈 전용 벽시계 Date). */
const wallMidnight = (wall) => new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()));

/**
 * 회차의 한국 날짜 열쇠("YYYY-MM-DD"). 반복 일정의 예외 회차(recurrence.exdates)는 이 열쇠로 저장한다.
 * 2026-12-12 #762: 반복 일정의 하루만 옮기거나 지울 수단이 없어, Alter의 '대체 일정' 카드가 원래 회차를 남겨 같은 날 두 건이 됐다.
 * @param {Date|string} value Date, ISO 문자열, 또는 이미 "YYYY-MM-DD"
 * @returns {string|null}
 */
export const occurrenceDateKey = (value) => {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return toWall(date).toISOString().slice(0, 10);
};

/** 예외 회차 열쇠 집합(없으면 빈 집합). */
const exdateSet = (event) => new Set((event?.recurrence?.exdates || []).map((d) => occurrenceDateKey(d)).filter(Boolean));

/**
 * @param {{ start: Date|string, end: Date|string, recurrence?: { type?: string, endDate?: Date|string|null, days?: number[] } }} event
 * @param {Date} queryStart
 * @param {Date} queryEnd
 * @param {{ max?: number }} [options] max: 회차 상한(없으면 기간 안 전부)
 * @returns {Array<{ start: Date, end: Date }>} 기간과 겹치는 회차. 반복이 아니면 그 일정 하나(겹칠 때).
 */
export const recurrenceSpans = (event, queryStart, queryEnd, { max = Infinity } = {}) => {
  const excluded = exdateSet(event);
  if (excluded.size === 0) return expandSpans(event, queryStart, queryEnd, { max });
  return expandSpans(event, queryStart, queryEnd)
    .filter((span) => !excluded.has(occurrenceDateKey(span.start)))
    .slice(0, max);
};

/**
 * 그 날짜에 이 반복 일정의 회차가 있으면 그 회차(예외로 뺀 회차는 없음으로 본다).
 * @param {object} event
 * @param {Date|string} occurrence 회차 시작 시각 또는 "YYYY-MM-DD"
 * @returns {{ start: Date, end: Date } | null}
 */
export const occurrenceOn = (event, occurrence) => {
  const key = occurrenceDateKey(occurrence);
  if (!key) return null;
  const dayStart = fromWall(new Date(`${key}T00:00:00.000Z`));
  const dayEnd = new Date(dayStart.getTime() + DAY_MS - 1);
  return recurrenceSpans(event, dayStart, dayEnd).find((span) => occurrenceDateKey(span.start) === key) || null;
};

/**
 * 반복 종료일: 그 한국 날짜의 끝까지(#2535). 화면은 종료일을 그날 0시 UTC(한국 9시)로 저장해,
 * 9시보다 늦은 마지막 날 회차가 빠졌다. 종료일은 날짜로 견준다.
 */
const recurrenceEndOf = (event) => {
  const raw = event?.recurrence?.endDate;
  if (!raw) return null;
  const key = occurrenceDateKey(raw);
  if (!key) return null;
  return new Date(fromWall(new Date(`${key}T00:00:00.000Z`)).getTime() + DAY_MS - 1);
};

/** 첫 회차 벽시계 시각에서 k번째 회차. 매달은 그달에 없는 날이면 그달 마지막 날로. */
const nthWall = (startWall, type, k) => {
  if (type === "daily") return new Date(startWall.getTime() + k * DAY_MS);
  if (type === "weekly") return new Date(startWall.getTime() + 7 * k * DAY_MS);
  if (type !== "monthly") return k === 0 ? startWall : null;
  const y = startWall.getUTCFullYear();
  const m = startWall.getUTCMonth() + k;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const day = Math.min(startWall.getUTCDate(), lastDay);
  return new Date(Date.UTC(y, m, day, startWall.getUTCHours(), startWall.getUTCMinutes(), startWall.getUTCSeconds(), startWall.getUTCMilliseconds()));
};

/** 기간 시작 바로 앞 회차 번호(오래된 반복 일정도 처음부터 세지 않게). */
const firstIndexNear = (startWall, type, fromWall) => {
  const gap = fromWall.getTime() - startWall.getTime();
  if (gap <= 0) return 0;
  if (type === "daily") return Math.max(0, Math.floor(gap / DAY_MS) - 1);
  if (type === "weekly") return Math.max(0, Math.floor(gap / (7 * DAY_MS)) - 1);
  if (type === "monthly") {
    const months = (fromWall.getUTCFullYear() - startWall.getUTCFullYear()) * 12 + fromWall.getUTCMonth() - startWall.getUTCMonth();
    return Math.max(0, months - 1);
  }
  return 0;
};

const expandSpans = (event, queryStart, queryEnd, { max = Infinity } = {}) => {
  const eventStart = new Date(event?.start);
  const eventEnd = new Date(event?.end);
  if (Number.isNaN(eventStart.getTime()) || Number.isNaN(eventEnd.getTime())) return [];
  const type = event?.recurrence?.type;
  if (!type || type === "none") {
    return eventEnd >= queryStart && eventStart <= queryEnd ? [{ start: eventStart, end: eventEnd }] : [];
  }
  const duration = eventEnd.getTime() - eventStart.getTime();
  const recurrenceEnd = recurrenceEndOf(event) ?? queryEnd;
  const effectiveEnd = recurrenceEnd < queryEnd ? recurrenceEnd : queryEnd;
  const spans = [];

  // 매주 + 요일 목록: 주 단위로 돌며 요일마다 한 회차(화면 API와 같은 비교).
  const days = Array.isArray(event.recurrence.days) ? event.recurrence.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [];
  if (type === "weekly" && days.length > 0) {
    const startWall = toWall(eventStart);
    const startDateOnly = fromWall(wallMidnight(startWall));
    const timeOfDay = startWall.getTime() - wallMidnight(startWall).getTime();
    const from = toWall(new Date(Math.max(startDateOnly.getTime(), queryStart.getTime())));
    let weekStart = wallMidnight(from);
    weekStart = new Date(weekStart.getTime() - weekStart.getUTCDay() * DAY_MS);
    while (fromWall(weekStart) <= effectiveEnd && spans.length < max) {
      for (const day of days) {
        const instanceWall = new Date(weekStart.getTime() + day * DAY_MS);
        const instanceDate = fromWall(instanceWall);
        if (instanceDate < startDateOnly || instanceDate > effectiveEnd) continue;
        const start = fromWall(new Date(instanceWall.getTime() + timeOfDay));
        const end = new Date(start.getTime() + duration);
        if (end >= queryStart && start <= queryEnd) spans.push({ start, end });
      }
      weekStart = new Date(weekStart.getTime() + 7 * DAY_MS);
    }
    return spans.sort((a, b) => a.start - b.start).slice(0, max);
  }

  // 매일·매달·요일 없는 매주: k번째 회차를 늘 첫 회차에서 센다(#2535). 앞 회차에 한 달을 더하면
  // 31일 일정이 2월에 3월 3일로 넘어가고 그 뒤로 3일에 머물렀다. 그달에 없는 날이면 그달 마지막 날.
  const startWall = toWall(eventStart);
  const first = firstIndexNear(startWall, type, toWall(new Date(queryStart.getTime() - duration)));
  for (let k = first; k < first + 5000 && spans.length < max; k += 1) {
    const wall = nthWall(startWall, type, k);
    if (!wall) break;
    const current = fromWall(wall);
    if (current > effectiveEnd) break;
    const end = new Date(current.getTime() + duration);
    if (end >= queryStart && current <= queryEnd) spans.push({ start: current, end });
  }
  return spans;
};
