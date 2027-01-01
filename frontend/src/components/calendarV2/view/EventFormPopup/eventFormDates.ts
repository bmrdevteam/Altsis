/** 일정 창 날짜 계산(#2533). "YYYY-MM-DD" 문자열끼리 셈한다(시간대와 무관). */
import { dayKey } from "i18n/schoolTime";

const toDay = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1) / 86400000;
};
const fromDay = (day: number) => dayKey(day * 86400000, "UTC");

/** 시작 날짜를 옮기면 종료 날짜도 같은 날수만큼 따라간다(일정 길이를 지킨다). */
export const endAfterStartMove = (oldStart: string, newStart: string, end: string) => {
  if (!oldStart || !newStart || !end) return end;
  return fromDay(toDay(end) + toDay(newStart) - toDay(oldStart));
};

/** 종료가 시작보다 앞서면 저장하지 않는다(서버도 거절한다). */
export const endsBeforeStart = (v: {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  isAllDay: boolean;
}) =>
  v.isAllDay
    ? v.endDate < v.startDate
    : `${v.endDate} ${v.endTime}` < `${v.startDate} ${v.startTime}`;

/** 저장할 종료 날짜. 매일·매주 반복은 회차가 하루 안에 끝나 종료 날짜 칸을 쓰지 않는다. */
export const savedEndDate = (recurrenceType: string, startDate: string, endDate: string) =>
  recurrenceType === "daily" || recurrenceType === "weekly" ? startDate : endDate;

/** 시작 날짜 칸의 onChange: 시작을 옮기고 종료를 같은 날수만큼 따라 옮긴다. */
export const moveStart =
  (startDate: string, setStart: (v: string) => void, setEnd: (f: (end: string) => string) => void) =>
  (next: string) => {
    if (!next) return;
    setEnd((end) => endAfterStartMove(startDate, next, end));
    setStart(next);
  };

const toMin = (date: string, time: string) => {
  const [h, m] = (time || "00:00").split(":").map(Number);
  return toDay(date) * 1440 + (h || 0) * 60 + (m || 0);
};
const fromMin = (min: number) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  const rem = ((min % 1440) + 1440) % 1440;
  return { date: fromDay(Math.floor(min / 1440)), time: `${pad(Math.floor(rem / 60))}:${pad(rem % 60)}` };
};

/** 시작 시각을 옮기면 종료도 같은 시간만큼 따라간다(#2533 남은 것). 날을 넘기면 종료 날짜도. */
export const endAfterStartTimeMove = (
  v: { startDate: string; startTime: string; endDate: string; endTime: string },
  nextStartTime: string
) => {
  if (!nextStartTime || !v.startTime || !v.endTime) return { date: v.endDate, time: v.endTime };
  return fromMin(toMin(v.endDate, v.endTime) + toMin(v.startDate, nextStartTime) - toMin(v.startDate, v.startTime));
};
