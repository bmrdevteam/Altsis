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

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

const toItem = (event: any, index: number): AgendaItem | null => {
  const start = new Date(event?.start);
  const end = new Date(event?.end ?? event?.start);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null;
  }
  return {
    key: `${event._id ?? "event"}-${start.getTime()}-${index}`,
    title: event.title || "제목 없음",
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

  const todayStart = startOfDay(now).getTime();
  const tomorrowStart = todayStart + DAY_MS;
  // Weeks run Sunday to Saturday, as in the weekly view.
  const nextWeekStart = todayStart + (7 - now.getDay()) * DAY_MS;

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

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export const weekdayLabel = (date: Date) => WEEKDAYS[date.getDay()];

const timeLabel = (date: Date) => {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const half = hours < 12 ? "오전" : "오후";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${half} ${hour12}:${minutes}`;
};

export const agendaTimeLabel = (item: AgendaItem) => {
  if (item.isAllDay) return "종일";
  const start = timeLabel(item.start);
  const end = timeLabel(item.end);
  const sameHalf = item.start.getHours() < 12 === item.end.getHours() < 12;
  // "오후 1:00 – 3:00" when both ends share 오전/오후
  return `${start} – ${sameHalf ? end.slice(3) : end}`;
};

export const todayLabel = (now: Date = new Date()) =>
  `${now.getMonth() + 1}월 ${now.getDate()}일 ${weekdayLabel(now)}요일`;
