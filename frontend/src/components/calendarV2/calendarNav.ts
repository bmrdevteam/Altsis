/**
 * 캘린더가 어느 날짜를 보이는지의 셈(일·주·월 공통). 화면은 「보던 날」 하나만 기억하고,
 * 보기마다 첫날은 여기서 구한다. 그래서 보기를 바꿔도 보던 때를 잃지 않는다.
 */
import { DateItem } from "./dateItem";
import { daysApart, ViewMode } from "./calendarTime";

const MODES: ViewMode[] = ["day", "week", "month"];
const MODE_KEY = "calendarMode";

/** 이 브라우저가 기억하는 보기. 고른 적이 없으면 주. */
export const loadViewMode = (): ViewMode => {
  const stored = window.localStorage.getItem(MODE_KEY) as ViewMode;
  return MODES.includes(stored) ? stored : "week";
};

export const saveViewMode = (mode: ViewMode) => window.localStorage.setItem(MODE_KEY, mode);

/** 그날이 든 하루·한 주(일요일부터)·한 달의 첫날 */
export const periodStart = (day: DateItem, mode: ViewMode): DateItem => {
  if (mode === "week") return day.getDateItemBefore(day.weekday());
  if (mode === "month") return new DateItem({ fields: { yyyy: day.yyyy, mm: day.mm, dd: 1 } });
  return day;
};

/** 화면에 보이는 기간을 앞(-1)이나 뒤(1)로 한 번 넘긴 첫날 */
export const shiftPeriod = (start: DateItem, mode: ViewMode, step: -1 | 1): DateItem => {
  if (mode === "month") return new DateItem({ fields: { yyyy: start.yyyy, mm: start.mm + step, dd: 1 } });
  return start.getDateItemAfter(step * (mode === "week" ? 7 : 1));
};

/** 보기를 바꿀 때 기준이 되는 날. 보이는 기간에 오늘이 있으면 오늘, 없으면 보던 날. */
export const anchorDay = (focus: DateItem, mode: ViewMode, today: DateItem): DateItem =>
  periodStart(focus, mode).text === periodStart(today, mode).text ? today : focus;

/**
 * 주 보기 제목의 「○월 n주차」. 달이 바뀌는 주는 오늘이 들어 있으면 오늘이 든 달로, 아니면 가운데 날(수요일)이 든 달로 센다.
 * 가운데 날만 보면 1월 1일에도 「12월 5주차」였다.
 */
export const weekOfMonth = (start: DateItem, today: DateItem) => {
  const day = anchorDay(start.getDateItemAfter(3), "week", today);
  const firstWeek = periodStart(periodStart(day, "month"), "week");
  return { year: day.yyyy, month: day.mm, week: Math.floor(daysApart(firstWeek.text, start.text) / 7) + 1 };
};
