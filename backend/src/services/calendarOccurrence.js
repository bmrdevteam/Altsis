/**
 * 반복 일정의 한 회차만 다루기(#762). 캘린더 화면 API와 Alter 일정 도구가 함께 쓴다.
 *
 * 예전에는 반복 일정에 예외 회차를 저장할 곳이 없어, "이번 주만 옮겨 줘"를 하면 반복 전체가 바뀌거나
 * 같은 날 새 일정을 하나 더 넣어 원래 회차와 두 건이 됐다. 이제 반복 일정은 빼낸 회차의 학교 날짜를
 * recurrence.exdates에 두고(펼칠 때 건너뜀), 옮긴 회차는 반복 없는 일정 한 건으로 따로 둔다.
 */

import { occurrenceDateKey, occurrenceOn } from "../utils/calendarRecurrence.js";

export const isRecurringEvent = (event) => Boolean(event?.recurrence?.type) && event.recurrence.type !== "none";

/** 동기화(수업·메모)에서 온 일정은 다음 동기화가 반복을 덮어써 예외가 사라지므로 회차만 다루지 않는다. */
export const isSyncedEvent = (event) => Boolean(event?.sourceType) && event.sourceType !== "manual";

export const OCCURRENCE_ERRORS = {
  NOT_RECURRING: "반복 일정이 아니어서 회차를 고를 수 없습니다.",
  SYNCED: "수업·메모에서 온 일정은 한 회차만 빼거나 옮길 수 없습니다.",
  NO_OCCURRENCE: "그 날짜에는 이 반복 일정의 회차가 없습니다.",
};

const plainRecurrence = (recurrence = {}) => ({
  type: recurrence.type,
  ...(recurrence.endDate ? { endDate: recurrence.endDate } : {}),
  days: [...(recurrence.days || [])],
  ...(recurrence.exdates?.length ? { exdates: [...recurrence.exdates] } : {}),
});

/**
 * 반복 일정에서 그 회차를 뺀다(저장은 부른 쪽이 한다).
 * @param {object} event CalendarEvent 문서
 * @param {Date|string} occurrence 회차 시작 시각 또는 학교 날짜 "YYYY-MM-DD"
 * @param {{ zone?: string }} [options] zone: 학교 시간대(없으면 서울)
 * @returns {{ key: string, span: { start: Date, end: Date } } | { error: keyof OCCURRENCE_ERRORS }}
 */
export const excludeOccurrence = (event, occurrence, { zone } = {}) => {
  if (!isRecurringEvent(event)) return { error: "NOT_RECURRING" };
  if (isSyncedEvent(event)) return { error: "SYNCED" };
  const span = occurrenceOn(event, occurrence, { zone });
  if (!span) return { error: "NO_OCCURRENCE" };
  const key = occurrenceDateKey(span.start, { zone });
  const exdates = [...new Set([...(event.recurrence.exdates || []), key])].sort();
  event.recurrence = { ...plainRecurrence(event.recurrence), exdates };
  return { key, span };
};

/**
 * 반복 일정에서 빼낸 회차 대신 둘 반복 없는 일정의 값. 바꾸지 않은 항목은 반복 일정을 따른다.
 * @param {object} event 반복 일정
 * @param {{ start: Date, end: Date }} span 원래 회차
 * @param {object} body 바꿀 값(title, description, start, end, isAllDay, color, reminder, scheduleStart, notifySchool)
 * @param {{ scope: string, calendarId?: unknown, user: unknown }} [placement] 새 일정을 둘 곳(services/eventPlacement.js). 없으면 반복 일정과 같은 곳
 */
export const detachedEventData = (event, span, body = {}, placement = event) => ({
  title: body.title ?? event.title,
  description: body.description ?? event.description ?? "",
  start: body.start ? new Date(body.start) : span.start,
  end: body.end ? new Date(body.end) : span.end,
  isAllDay: body.isAllDay ?? event.isAllDay ?? false,
  scope: placement.scope,
  ...(event.school ? { school: event.school } : {}),
  user: placement.user,
  recurrence: { type: "none" },
  color: body.color ?? event.color,
  ...(placement.calendarId ? { calendarId: placement.calendarId } : {}),
  ...(body.reminder || event.reminder ? { reminder: body.reminder ?? event.reminder } : {}),
  scheduleStart: { enabled: (body.scheduleStart ?? event.scheduleStart)?.enabled === true },
  sourceType: "manual",
  // 학교 전체 알림은 학교 일정에만 있다. 학교 일정을 둘 자격은 placement를 정할 때 본다.
  notifySchool: placement.scope === "school" && (body.notifySchool ?? event.notifySchool) === true,
});

/**
 * 반복 전체를 고칠 때 화면은 누른 회차의 날짜·시각을 보낸다. 그대로 저장하면 반복의 첫날이 그 회차로 당겨져
 * 앞 회차가 사라진다. 누른 회차에서 옮긴 만큼만 반복 시작을 옮긴다.
 * @param {{ zone?: string }} [options] zone: 학교 시간대(없으면 서울)
 * @returns {{ start: Date, end: Date } | null}
 */
export const shiftSeriesFromOccurrence = (event, occurrence, start, end, { zone } = {}) => {
  const span = occurrenceOn(event, occurrence, { zone });
  if (!span || !start || !end) return null;
  const newStart = new Date(start);
  const newEnd = new Date(end);
  if (Number.isNaN(newStart.getTime()) || Number.isNaN(newEnd.getTime())) return null;
  const shift = newStart.getTime() - span.start.getTime();
  const seriesStart = new Date(new Date(event.start).getTime() + shift);
  return { start: seriesStart, end: new Date(seriesStart.getTime() + Math.max(0, newEnd - newStart)) };
};
