/**
 * 개인 일정을 새로 넣거나 옮길 때 그 시간에 걸린 다른 일정. 확인 카드에 적어 누르기 전에 보게 한다.
 * 2026-12-11 하루 평가 6번: "학부모 상담 30분 늦춰 줘"에 카드만 만들고, 늦춘 시간이 다른 일과
 * 겹치는지는 말하지 않았다. 모델이 따로 조회하길 기대하지 않고 쓰기 도구가 직접 본다.
 * 종일 일정은 거의 모든 시간과 겹쳐 소음이 되므로 뺀다. 조회가 실패하면 조용히 넘어가고,
 * 다 읽고 겹치는 일이 없을 때만 "겹치는 다른 일정은 없습니다"라고 적는다.
 */

import { logger } from "../../../log/logger.js";
import { listPersonalCalendarEvents } from "./personalCalendar.js";
import { listSchoolCalendarEvents } from "./schoolCalendar.js";
import { seoulParts } from "./wallTime.js";

const SHOWN = 3;
export const NO_CLASH = " 이 시간에 겹치는 다른 일정은 없습니다.";

/** [start,end)가 겹치는 시각 일정. excludeId인 일정(옮기는 그 일정)은 뺀다. */
export const overlapping = (events = [], { start, end, excludeId = "" } = {}) => {
  const from = new Date(start).getTime();
  const to = new Date(end).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return [];
  const seen = new Set();
  return events
    .filter((event) => event && event.isAllDay !== true)
    .filter((event) => !excludeId || String(event._id || "") !== String(excludeId))
    .filter((event) => {
      const s = new Date(event.start).getTime();
      const e = new Date(event.end).getTime();
      return Number.isFinite(s) && Number.isFinite(e) && s < to && from < e;
    })
    .filter((event) => {
      const key = `${event.title}|${new Date(event.start).getTime()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => new Date(a.start) - new Date(b.start));
};

/** 카드에 붙일 한 문장. 겹치는 일이 없으면 "". */
export const clashLine = (events = []) => {
  if (!events.length) return "";
  const shown = events
    .slice(0, SHOWN)
    .map((event) => `「${String(event.title || "일정").slice(0, 40)}」(${seoulParts(event.start).time}~${seoulParts(event.end).time})`)
    .join(", ");
  const rest = events.length > SHOWN ? ` 외 ${events.length - SHOWN}건` : "";
  return ` 이 시간과 겹치는 일정: ${shown}${rest}.`;
};

/**
 * 새 시간과 겹치는 내 일정(개인·수업)과 학교 일정을 찾아 카드 문장으로 준다.
 * @param {object} ctx 도구 ctx (academyId, user, schoolId; 시험에서는 listPersonalEvents·listSchoolEvents)
 * @param {{ start: Date, end: Date, isAllDay?: boolean, excludeId?: string }} slot
 */
export const clashNote = async (ctx = {}, { start, end, isAllDay = false, excludeId = "" } = {}) => {
  if (isAllDay || !ctx.academyId || !ctx.user?._id) return "";
  try {
    const personal = ctx.listPersonalEvents || listPersonalCalendarEvents;
    const school = ctx.listSchoolEvents || listSchoolCalendarEvents;
    const schoolId = ctx.schoolId || ctx.school?._id;
    const [mine, shared] = await Promise.all([
      personal(ctx.academyId, ctx.user._id, start, end),
      schoolId ? school(ctx.academyId, schoolId, start, end) : [],
    ]);
    // 다 읽었는데 겹치는 일이 없으면 그렇다고 적는다. 본 것과 안 본 것이 카드에서 구분되게(2026-12-11 6번 재측정).
    return clashLine(overlapping([...(mine || []), ...(shared || [])], { start, end, excludeId })) || NO_CLASH;
  } catch (err) {
    logger.error(`alter time clash: ${err.message}`);
    return "";
  }
};
