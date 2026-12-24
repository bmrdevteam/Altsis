/**
 * 구글 캘린더 일정 ↔ Alter가 보는 모양. 시각은 한국 시간.
 */

import { DEFAULT_TIMEZONE } from "../../core/limits.js";
import { clip, compact } from "./compact.js";
import { allDayDate, allDayLabel, DATE_RE, seoulDateTime, seoulLabel, seoulStamp } from "./wallTime.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const ymd = (date) => date.toISOString().slice(0, 10);

/** 종일 일정의 끝 날짜는 구글에서 다음 날(포함하지 않음)이다. 사람이 보는 마지막 날로 바꾼다. */
const lastAllDay = (endDate, startDate) => {
  const end = allDayDate(endDate);
  if (!end) return startDate;
  const last = ymd(new Date(end.getTime() - DAY_MS));
  return last < startDate ? startDate : last;
};

/** 구글 일정 하나를 모델이 볼 모양으로. 글은 다른 사람이 썼을 수 있다(초대 일정). */
export const projectGoogleEvent = (event = {}) => {
  const allDay = DATE_RE.test(String(event?.start?.date || ""));
  const start = allDay ? event.start.date : seoulStamp(event?.start?.dateTime);
  const end = allDay ? lastAllDay(event?.end?.date, event.start.date) : seoulStamp(event?.end?.dateTime);
  return compact({
    title: clip(event?.summary, 80) || "(제목 없음)",
    start,
    end: end && end !== start ? end : undefined,
    allDay: allDay ? true : undefined,
    location: clip(event?.location, 80) || undefined,
    memo: clip(event?.description, 120) || undefined,
    // 초대받은 일정은 누가 만들었는지 알려 준다(본인이 만든 일정에는 붙이지 않는다).
    organizer: event?.organizer?.self === true ? undefined : clip(event?.organizer?.email, 80) || undefined,
    recurring: event?.recurringEventId ? true : undefined,
    declined: Array.isArray(event?.attendees) && event.attendees.some((a) => a?.self && a?.responseStatus === "declined")
      ? true
      : undefined,
  });
};

/**
 * 모델이 적은 날짜·시각 → 구글에 넣을 일정과 카드 문구.
 * @returns {{ error: string, summary: string } | { body: object, label: string }}
 */
export const planGoogleEvent = ({ title, date, startTime, endTime, memo, location }) => {
  const extra = compact({
    description: String(memo || "").trim() || undefined,
    location: String(location || "").trim() || undefined,
  });
  if (!startTime) {
    if (endTime) return { error: "INVALID_INPUT", summary: "끝 시각만 있고 시작 시각이 없습니다." };
    const day = allDayDate(date);
    if (!day) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
    return {
      body: { summary: title, start: { date }, end: { date: ymd(new Date(day.getTime() + DAY_MS)) }, ...extra },
      label: `${allDayLabel(day)} 종일`,
      said: { key: "say.value.allDay", params: { day: date } }, // 다른 언어 화면이 날짜를 그 언어로 그린다(core/say.js)
    };
  }
  const start = seoulDateTime(date, startTime);
  if (!start) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
  const end = endTime ? seoulDateTime(date, endTime) : new Date(start.getTime() + 60 * 60 * 1000);
  if (end <= start) return { error: "INVALID_INPUT", summary: "끝 시각이 시작 시각보다 늦어야 합니다." };
  return {
    body: {
      summary: title,
      start: { dateTime: start.toISOString(), timeZone: DEFAULT_TIMEZONE },
      end: { dateTime: end.toISOString(), timeZone: DEFAULT_TIMEZONE },
      ...extra,
    },
    label: `${seoulLabel(start)} ~ ${endTime || seoulLabel(end).slice(-5)}`,
    said: { key: "say.value.timeRange", params: { at: start.toISOString(), until: end.toISOString() } },
  };
};
