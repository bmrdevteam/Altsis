/**
 * 요청에 날짜가 나오면 그날의 학교 행사를 코드로 찾아 한 줄로 붙인다.
 * 모델은 규정을 찾고도 그날이 시험 기간인지 학교 일정을 보지 않았다(2026-12-11 하루 평가 5번:
 * "12월 17일 체험학습"에 기말고사(16~18일)를 짚지 못함). 날짜를 물으면 그날 일정을 먼저 아는 게 맞으므로
 * 도구 호출을 기다리지 않고 턴 앞에 사실로 준다. 되풀이 일과(매일 예배 등)는 뺀다.
 */

import { logger } from "../../../log/logger.js";
import { koDateLabel, kstToday, mentionedDates } from "../../core/koDates.js";
import { listSchoolCalendarEvents } from "./schoolCalendar.js";
import { wallDateTime, wallStamp, zoneFrom, zoneOpt } from "./wallTime.js";
import { conn } from "../../../_database/mongodb/index.js";
import { dayKey } from "../../core/time.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const SOON_DAYS = 7;
/** UTC 자정 ms → "2026-12-14". */
const stampOf = (t) => dayKey(t, "UTC");
/** 날짜(UTC 자정 ms)에서 days일 뒤 날이 학교 시간대에서 시작하는 순간. */
const dayStart = (t, days, at) => wallDateTime(stampOf(t + days * DAY_MS), "00:00", at);
const eventStartDay = (e, at) => (wallStamp(e?.start, e?.isAllDay === true, at) || "").slice(0, 10);
const eventEndDay = (e, at) => (wallStamp(e?.end, e?.isAllDay === true, at) || "").slice(0, 10) || eventStartDay(e, at);

const shortDay = (stamp) => {
  const [, m, d] = String(stamp || "").slice(0, 10).split("-").map(Number);
  return m && d ? `${m}월 ${d}일` : "";
};

/** 행사 한 건: "2학기 기말고사(12월 16일~12월 18일)", 하루짜리 시각 행사는 "교직원 회의(15:30)". */
export const eventPhrase = (event, at) => {
  const allDay = event?.isAllDay === true;
  const start = wallStamp(event?.start, allDay, at);
  const end = wallStamp(event?.end, allDay, at);
  const title = String(event?.title || "").trim().slice(0, 60);
  if (!title || !start) return "";
  const startDay = shortDay(start);
  const endDay = shortDay(end);
  if (endDay && endDay !== startDay) return `${title}(${startDay}~${endDay})`;
  const time = !allDay && start.length > 10 ? start.slice(11, 16) : "";
  return time ? `${title}(${time})` : title;
};

/**
 * 여러 날 행사가 끝난 다음 첫 평일(UTC 자정 ms, koDateLabel용). 하루짜리면 null.
 * "그날은 안 돼요"에서 멈추지 않고 대안 날짜를 함께 주려고(2026-12-11 하루 평가 5번: 기말고사는 짚었지만 언제면 되는지 없음).
 */
export const firstWeekdayAfter = (event, at) => {
  const allDay = event?.isAllDay === true;
  const start = wallStamp(event?.start, allDay, at).slice(0, 10);
  const end = wallStamp(event?.end, allDay, at).slice(0, 10);
  if (!start || !end || end === start) return null;
  const [y, m, d] = end.split("-").map(Number);
  if (!y || !m || !d) return null;
  let t = Date.UTC(y, m - 1, d) + DAY_MS;
  while ([0, 6].includes(new Date(t).getUTCDay())) t += DAY_MS;
  return t;
};

const ASKS = "?";
const EVENT = "행사";
const PLAN = "일정";
/** 그날 일정이 있는지를 묻는 말인가. 이때만 없는 날도 알려 준다. */
const asksEvents = (message) => message.includes(ASKS) && (message.includes(EVENT) || message.includes(PLAN));

/**
 * 행사가 없는 날은 뺀다. 「학교 행사 없음」을 넘기면 적지 말라고 해도 안내문·품의서의 답에 「그날은 학교 행사가 없습니다」가 붙었고,
 * 다음 턴에는 이 줄이 없어 「확인하지 않고 한 말」이라고 뒤집었다(2026-12-28 #2847 28묶음).
 * @param {number[]} dates mentionedDates가 낸 날짜
 * @param {(t: number) => object[]} eventsOn 그날 행사 목록
 */
export const dateEventsLine = (dates = [], eventsByDate = new Map(), soonByDate = new Map(), at = undefined, { empty = false } = {}) => {
  if (!dates.length) return "";
  const parts = dates.flatMap((t) => {
    const events = eventsByDate.get(t) || [];
    const phrases = [...new Set(events.map((e) => eventPhrase(e, at)).filter(Boolean))].slice(0, 5);
    const after = events.map((e) => firstWeekdayAfter(e, at)).filter((x) => x && x > t);
    const next = after.length ? ` (이 기간이 끝난 뒤 첫 평일: ${koDateLabel(Math.max(...after))})` : "";
    const soon = [...new Set((soonByDate.get(t) || []).map((e) => eventPhrase(e, at)).filter(Boolean))].slice(0, 3);
    const ahead = soon.length ? ` (그 뒤 일주일 안: ${soon.join(", ")})` : "";
    if (phrases.length) return [`${koDateLabel(t)}: ${phrases.join(", ")}${next}${ahead}`];
    if (empty) return [`${koDateLabel(t)}: 학교 일정에 등록된 행사 없음${ahead}`];
    return ahead ? [`${koDateLabel(t)}${ahead}`] : [];
  });
  if (!parts.length) return "";
  return `요청에 나온 날짜의 학교 일정(코드로 찾음, 답에 필요하면 그대로 쓰세요): ${parts.join(" / ")}.`;
};

/** 턴 앞에 붙일 한 줄. 날짜가 없거나 학교를 모르면 빈 글. */
export const loadDateEventsNote = async (ctx, message, now = new Date()) => {
  const dates = mentionedDates(message, now, zoneFrom(ctx));
  const schoolId = ctx?.school?._id;
  if (!dates.length || !ctx?.academyId || !schoolId) return "";
  // 연결 없는 학원(테스트·평가)에서는 DB를 부르지 않는다. 시험은 ctx.listSchoolEvents로 넣는다.
  if (!ctx.listSchoolEvents && !conn[ctx.academyId]) return "";
  try {
    const load = ctx.listSchoolEvents || listSchoolCalendarEvents;
    const byDate = new Map();
    const soonByDate = new Map();
    for (const t of dates) {
      // 그날과 그 뒤 일주일을 한 번에 읽는다. 기한을 정할 때는 바로 뒤의 시험·행사도 근거가 된다
      // (2026-12-12 하루 평가 7번: 12월 14일 제출을 권하면서 16일 기말고사를 몰랐음).
      const start = dayStart(t, 0, ctx);
      const end = new Date(dayStart(t, SOON_DAYS + 1, ctx).getTime() - 1);
      const events = ((await load(ctx.academyId, schoolId, start, end, zoneOpt(ctx))) || []).filter(
        (e) => !e?.recurrence?.type || e.recurrence.type === "none"
      );
      const day = stampOf(t);
      byDate.set(t, events.filter((e) => eventStartDay(e, ctx) <= day && eventEndDay(e, ctx) >= day));
      soonByDate.set(t, events.filter((e) => eventStartDay(e, ctx) > day));
    }
    return dateEventsLine(dates, byDate, soonByDate, ctx, { empty: asksEvents(String(message || "")) });
  } catch (err) {
    logger.error(`alter date events: ${err.message}`);
    return "";
  }
};

/**
 * 요청에 나온 날짜마다 그날 학교 행사 한 줄: Map(요일 글자 → "12월 17일(목) 2학기 기말고사(12월 16일~12월 18일)").
 * 시간표 도구가 "목요일로 옮기면"을 따질 때 그 목요일이 시험 날인지 함께 보게 한다(2026-12-12 하루 평가 8번:
 * 대안으로 기말고사 날 칸을 그대로 권함). 행사가 없는 날은 넣지 않는다. 실패하면 빈 Map.
 */
export const loadDayEventsByWeekday = async (ctx, message, now = new Date()) => {
  const out = new Map();
  const dates = mentionedDates(message, now, zoneFrom(ctx));
  const schoolId = ctx?.school?._id;
  if (!dates.length || !ctx?.academyId || !schoolId) return out;
  if (!ctx.listSchoolEvents && !conn[ctx.academyId]) return out;
  try {
    const load = ctx.listSchoolEvents || listSchoolCalendarEvents;
    for (const t of dates) {
      const start = dayStart(t, 0, ctx);
      const end = new Date(dayStart(t, 1, ctx).getTime() - 1);
      const events = ((await load(ctx.academyId, schoolId, start, end, zoneOpt(ctx))) || []).filter(
        (e) => !e?.recurrence?.type || e.recurrence.type === "none"
      );
      const phrases = [...new Set(events.map((e) => eventPhrase(e, ctx)).filter(Boolean))].slice(0, 3);
      if (phrases.length) out.set(koDateLabel(t).slice(-2, -1), `${koDateLabel(t)} ${phrases.join(", ")}`);
    }
  } catch (err) {
    logger.error(`alter day events by weekday: ${err.message}`);
  }
  return out;
};

/**
 * 요청에 나온 첫 날짜가 든 주의 월~금, 날마다 학교 행사: [{ day: "월", label: "12월 14일(월)", events: "..."|"" }].
 * 오늘 이후의 날만 낸다. 시간표 도구가 시험·행사 날을 피한 대안 칸을 찾는 데 쓴다(2026-12-12 하루 평가 8번:
 * 대안이 기말고사 목요일 칸뿐이라 "시험 일정 확인이 먼저"로 끝남, 같은 주 월요일은 비어 있었다). 실패하면 [].
 */
export const loadWeekDays = async (ctx, message, now = new Date()) => {
  const dates = mentionedDates(message, now, zoneFrom(ctx));
  const schoolId = ctx?.school?._id;
  if (!dates.length || !ctx?.academyId || !schoolId) return [];
  if (!ctx.listSchoolEvents && !conn[ctx.academyId]) return [];
  try {
    const first = dates[0];
    const monday = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY_MS;
    const load = ctx.listSchoolEvents || listSchoolCalendarEvents;
    const events = ((await load(ctx.academyId, schoolId, dayStart(monday, 0, ctx), new Date(dayStart(monday, 5, ctx).getTime() - 1), zoneOpt(ctx))) || []).filter(
      (e) => !e?.recurrence?.type || e.recurrence.type === "none"
    );
    const today = kstToday(now, zoneFrom(ctx));
    const out = [];
    for (let i = 0; i < 5; i += 1) {
      const t = monday + i * DAY_MS;
      if (t <= today) continue;
      const day = stampOf(t);
      const on = events.filter((e) => eventStartDay(e, ctx) <= day && eventEndDay(e, ctx) >= day);
      const label = koDateLabel(t);
      out.push({ day: label.slice(-2, -1), label, events: [...new Set(on.map((e) => eventPhrase(e, ctx)).filter(Boolean))].slice(0, 3).join(", ") });
    }
    return out;
  } catch (err) {
    logger.error(`alter week days: ${err.message}`);
    return [];
  }
};
