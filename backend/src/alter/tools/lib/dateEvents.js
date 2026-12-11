/**
 * 요청에 날짜가 나오면 그날의 학교 행사를 코드로 찾아 한 줄로 붙인다.
 * 모델은 규정을 찾고도 그날이 시험 기간인지 학교 일정을 보지 않았다(2026-12-11 하루 평가 5번:
 * "12월 17일 체험학습"에 기말고사(16~18일)를 짚지 못함). 날짜를 물으면 그날 일정을 먼저 아는 게 맞으므로
 * 도구 호출을 기다리지 않고 턴 앞에 사실로 준다. 되풀이 일과(매일 예배 등)는 뺀다.
 */

import { logger } from "../../../log/logger.js";
import { koDateLabel, mentionedDates } from "../../core/koDates.js";
import { listSchoolCalendarEvents } from "./schoolCalendar.js";
import { seoulStamp } from "./wallTime.js";
import { conn } from "../../../_database/mongodb/index.js";

const KST_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const shortDay = (stamp) => {
  const [, m, d] = String(stamp || "").slice(0, 10).split("-").map(Number);
  return m && d ? `${m}월 ${d}일` : "";
};

/** 행사 한 건: "2학기 기말고사(12월 16일~12월 18일)", 하루짜리 시각 행사는 "교직원 회의(15:30)". */
export const eventPhrase = (event) => {
  const allDay = event?.isAllDay === true;
  const start = seoulStamp(event?.start, allDay);
  const end = seoulStamp(event?.end, allDay);
  const title = String(event?.title || "").trim().slice(0, 60);
  if (!title || !start) return "";
  const startDay = shortDay(start);
  const endDay = shortDay(end);
  if (endDay && endDay !== startDay) return `${title}(${startDay}~${endDay})`;
  const time = !allDay && start.length > 10 ? start.slice(11, 16) : "";
  return time ? `${title}(${time})` : title;
};

/**
 * @param {number[]} dates mentionedDates가 낸 날짜
 * @param {(t: number) => object[]} eventsOn 그날 행사 목록
 */
export const dateEventsLine = (dates = [], eventsByDate = new Map()) => {
  if (!dates.length) return "";
  const parts = dates.map((t) => {
    const phrases = [...new Set((eventsByDate.get(t) || []).map(eventPhrase).filter(Boolean))].slice(0, 5);
    return `${koDateLabel(t)}: ${phrases.length ? phrases.join(", ") : "학교 행사 없음"}`;
  });
  return `요청에 나온 날짜의 학교 일정(코드로 찾음, 답에 필요하면 그대로 쓰세요): ${parts.join(" / ")}.`;
};

/** 턴 앞에 붙일 한 줄. 날짜가 없거나 학교를 모르면 빈 글. */
export const loadDateEventsNote = async (ctx, message, now = new Date()) => {
  const dates = mentionedDates(message, now);
  const schoolId = ctx?.school?._id;
  if (!dates.length || !ctx?.academyId || !schoolId) return "";
  // 연결 없는 학원(테스트·평가)에서는 DB를 부르지 않는다. 시험은 ctx.listSchoolEvents로 넣는다.
  if (!ctx.listSchoolEvents && !conn[ctx.academyId]) return "";
  try {
    const load = ctx.listSchoolEvents || listSchoolCalendarEvents;
    const byDate = new Map();
    for (const t of dates) {
      const start = new Date(t - KST_MS);
      const end = new Date(t - KST_MS + DAY_MS - 1);
      const events = (await load(ctx.academyId, schoolId, start, end)) || [];
      byDate.set(
        t,
        events.filter((e) => !e?.recurrence?.type || e.recurrence.type === "none")
      );
    }
    return dateEventsLine(dates, byDate);
  } catch (err) {
    logger.error(`alter date events: ${err.message}`);
    return "";
  }
};
