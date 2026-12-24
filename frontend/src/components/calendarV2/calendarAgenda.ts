import i18n from "i18n";
import { formatLongDate, weekdayLabel as shortWeekday } from "i18n/format";
import { screenParts } from "i18n/schoolTime";
import { allDaySpan, dayStartAfter, dayStartInstant, instantDayKey } from "./calendarTime";
/**
 * Summary of the raw calendar events for the side panel of the new design
 * style: what is on today, what comes next, and how many events are left
 * this week.
 */

export type AgendaItem = {
  key: string;
  title: string;
  start: Date;
  end: Date;
  isAllDay: boolean;
  color: string;
};

export type Agenda = {
  todayCount: number;
  remainingThisWeek: number;
  upcoming: AgendaItem[];
};

/** 그 순간이 든 날이 화면 시각으로 시작하는 순간 */
const startOfDay = (date: Date) => dayStartInstant(instantDayKey(date));

const toItem = (event: any, index: number): AgendaItem | null => {
  const savedStart = new Date(event?.start);
  const savedEnd = new Date(event?.end ?? event?.start);
  if (Number.isNaN(savedStart.getTime()) || Number.isNaN(savedEnd.getTime())) {
    return null;
  }
  // 종일 일정은 날짜로 저장된다. 그 날짜들의 화면 시각 구간으로 바꿔 두면 아래는 순간만 다루면 된다.
  const { start, end } = event.isAllDay ? allDaySpan(savedStart, savedEnd) : { start: savedStart, end: savedEnd };
  return {
    key: `${event._id ?? "event"}-${savedStart.getTime()}-${index}`,
    title: event.title || i18n.t("common:cal.untitled"),
    start,
    end,
    isAllDay: !!event.isAllDay,
    color: event.color || "var(--primary-color)",
  };
};

/** An all-day event has "started" once its day has begun. */
const startsAfter = (item: AgendaItem, now: Date) =>
  item.isAllDay
    ? startOfDay(item.start).getTime() > startOfDay(now).getTime()
    : item.start.getTime() > now.getTime();

export const buildAgenda = (
  events: any[],
  now: Date = new Date(),
  limit = 3,
): Agenda => {
  const items = (events || [])
    .map(toItem)
    .filter((item): item is AgendaItem => item !== null);

  const today = startOfDay(now);
  const todayStart = today.getTime();
  const tomorrowStart = dayStartAfter(today, 1).getTime();
  // Weeks run Sunday to Saturday, as in the weekly view.
  const nextWeekStart = dayStartAfter(today, 7 - screenParts(now).weekday).getTime();

  const todayCount = items.filter(
    (item) =>
      item.start.getTime() < tomorrowStart &&
      Math.max(item.end.getTime(), item.start.getTime() + 1) > todayStart,
  ).length;

  const future = items
    .filter((item) => startsAfter(item, now))
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  return {
    todayCount,
    remainingThisWeek: future.filter(
      (item) => item.start.getTime() < nextWeekStart,
    ).length,
    upcoming: future.slice(0, limit),
  };
};

export const weekdayLabel = (date: Date) => shortWeekday(screenParts(date).weekday);

/** 그 순간의 화면 날짜(일) */
export const dayOfMonth = (date: Date) => screenParts(date).day;

/** 시각을 오전·오후와 시:분으로 나눈다 */
const clockOf = (date: Date) => {
  const { hour: hours, minute } = screenParts(date);
  const half = i18n.t(hours < 12 ? "common:cal.time.am" : "common:cal.time.pm");
  const clock = `${hours % 12 === 0 ? 12 : hours % 12}:${String(minute).padStart(2, "0")}`;
  return { half, clock, text: i18n.t("common:cal.time.at", { half, clock }) };
};

export const agendaTimeLabel = (item: AgendaItem) => {
  if (item.isAllDay) return i18n.t("common:cal.allDay");
  const start = clockOf(item.start);
  const end = clockOf(item.end);
  // 양 끝이 같은 오전·오후면 한 번만 적는다: 「오후 1:00 – 3:00」
  return start.half === end.half
    ? i18n.t("common:cal.time.rangeSame", { half: start.half, start: start.clock, end: end.clock })
    : i18n.t("common:cal.time.range", { start: start.text, end: end.text });
};

export const todayLabel = (now: Date = new Date()) =>
  formatLongDate(now, "mdw");
