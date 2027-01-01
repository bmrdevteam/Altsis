/**
 * "방학 전까지 수업 몇 번 남았어?"를 코드가 센다.
 * 저가 모델은 요일과 날짜 범위를 세지 못해 방학 날짜만 되묻고 끝냈다(2026-12-12 햇살중 새 질문:
 * "기말고사 끝나고 방학 전까지 2학년 과학 수업 몇 번 남았어?"에 횟수도 계획도 없음). 학기 끝 날짜(season.period.end)와
 * 학교 일정이 이미 있으므로, 수업 요일마다 날짜를 늘어놓고 시험·행사·공휴일을 짚어 횟수를 사실로 준다.
 * 방학 날짜는 학교 일정에 "방학"이 있으면 그 앞날까지, 없으면 학기 끝까지로 세고 그 기준을 함께 적는다.
 */

import { logger } from "../../../log/logger.js";
import { Season } from "../../../models/index.js";
import { koDateLabel, kstToday } from "../../core/koDates.js";
import { particle } from "../../core/particle.js";

import { listSchoolCalendarEvents } from "./schoolCalendar.js";
import { wallDateTime, wallStamp, zoneFrom, zoneOpt } from "./wallTime.js";
import { blockDay } from "./timeBlock.js";
import { conn } from "../../../_database/mongodb/index.js";
import { dayKey } from "../../core/time.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 200;
const CHUNK_DAYS = 7;
const DAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 양력 고정 공휴일(MM-DD). 설·추석 같은 음력 휴일은 학교 일정에 없으면 세지 못한다고 적는다. */
export const FIXED_HOLIDAYS = new Map([
  ["01-01", "신정"],
  ["03-01", "삼일절"],
  ["05-05", "어린이날"],
  ["06-06", "현충일"],
  ["08-15", "광복절"],
  ["10-03", "개천절"],
  ["10-09", "한글날"],
  ["12-25", "성탄절"],
]);

const REMAIN_RE = /(남은|남았|남아|몇\s*(?:번|회|차시|시간)|방학\s*(?:전|까지|직전)|학기\s*(?:끝|말|마지막)|종업)/;
const CLASS_RE = /(수업|차시|시간|교시|진도)/;

const COUNT_RE = /몇\s*(?:번|회|차시|시간)/;
const SPAN_RE = /(남|방학|학기|까지|끝|종업)/;

/** 남은 수업 횟수를 묻는 요청인가. "과학 몇 번 남았어"처럼 '수업'이 빠져도 횟수+기간이면 본다. */
export const asksRemaining = (text = "") => {
  const s = String(text);
  return (REMAIN_RE.test(s) && CLASS_RE.test(s)) || (COUNT_RE.test(s) && SPAN_RE.test(s));
};

const stampOf = (t) => dayKey(t, "UTC");
const tOf = (stamp) => {
  const [y, m, d] = String(stamp || "").slice(0, 10).split("-").map(Number);
  return y && m && d ? Date.UTC(y, m - 1, d) : null;
};
const eventStartDay = (e, at) => (wallStamp(e?.start, e?.isAllDay === true, at) || "").slice(0, 10);
const eventEndDay = (e, at) => (wallStamp(e?.end, e?.isAllDay === true, at) || "").slice(0, 10) || eventStartDay(e, at);
const titleOf = (e) => String(e?.title || "").trim().slice(0, 40);
const shortLabel = (t) => koDateLabel(t).replace(/^(\d+)월 (\d+)일/, "$1/$2");

const VACATION_RE = /방학/;
const AFTER_RE = /^\s*(?:이|가|을|를)?\s*(?:끝나|끝난|마치|마친|지나|지난|뒤|후|이후|다음)/;

/** 행사 제목에서 요청과 맞춰 볼 낱말: "2학기 기말고사" → ["기말고사"]. */
const titleWords = (title) =>
  String(title || "")
    .split(/[\s·,()]+/)
    .map((w) => w.replace(/^\d+학기$|^\d+학년$/, ""))
    .filter((w) => w.length >= 2);

/**
 * 셈의 시작: 요청이 "<행사> 끝나고"라면 그 행사 끝난 다음 날, 아니면 내일.
 * @returns {{ t: number, after?: string }}
 */
export const rangeStart = (message, events = [], today, at = undefined) => {
  const text = String(message || "");
  let best = null;
  for (const e of events) {
    for (const word of titleWords(e?.title)) {
      const at = text.indexOf(word);
      if (at < 0 || !AFTER_RE.test(text.slice(at + word.length, at + word.length + 8))) continue;
      const end = tOf(eventEndDay(e, at));
      if (end == null || end < today) continue;
      if (!best || end < best.end) best = { end, after: titleOf(e) };
    }
  }
  return best ? { t: best.end + DAY_MS, after: best.after } : { t: today + DAY_MS };
};

/**
 * 셈의 끝: 학교 일정의 첫 "방학" 행사. "방학식"은 그날까지 수업일로, 그 밖의 방학은 시작 앞날까지.
 * 없으면 학기 끝 날짜.
 * @returns {{ t: number, basis: string } | null}
 */
export const rangeEnd = (events = [], from, seasonEnd, at = undefined) => {
  const vac = events
    .filter((e) => VACATION_RE.test(titleOf(e)))
    .map((e) => ({ e, t: tOf(eventStartDay(e, at)) }))
    .filter(({ t }) => t != null && t >= from)
    .sort((a, b) => a.t - b.t)[0];
  if (vac) {
    const title = titleOf(vac.e);
    const ceremony = /방학식/.test(title);
    return { t: ceremony ? vac.t : vac.t - DAY_MS, basis: `학교 일정의 ${title}(${shortLabel(vac.t)}) ${ceremony ? "날까지" : "전날까지"}` };
  }
  const end = tOf(seasonEnd);
  if (end == null) return null;
  return { t: end, basis: `학교 일정에 방학 날짜가 없어 학기 끝 ${shortLabel(end)}까지` };
};

/** 수업의 요일별 교시 수: Map("화" → 2). */
const meetDays = (time = []) => {
  const out = new Map();
  for (const block of time || []) {
    const day = blockDay(block);
    if (!day) continue;
    out.set(day, (out.get(day) || 0) + 1);
  }
  return out;
};

/**
 * 한 수업의 남은 수업 날 셈.
 * @returns {{ total: number, periods: number, clear: number, eventDays: string[], holidays: string[] }}
 */
export const countMeetings = (course, from, to, events = [], at = undefined) => {
  const days = meetDays(course?.time);
  const out = { total: 0, periods: 0, clear: 0, eventDays: [], holidays: [], first: null, last: null };
  if (!days.size || to < from) return out;
  for (let t = from, n = 0; t <= to && n < MAX_DAYS; t += DAY_MS, n += 1) {
    const day = DAYS[new Date(t).getUTCDay()];
    if (!days.has(day)) continue;
    const stamp = stampOf(t);
    const holiday = FIXED_HOLIDAYS.get(stamp.slice(5));
    if (holiday) {
      out.holidays.push(`${shortLabel(t)} ${holiday}`);
      continue;
    }
    out.total += 1;
    out.periods += days.get(day);
    if (out.first == null) out.first = t;
    out.last = t;
    const on = events.filter((e) => eventStartDay(e, at) <= stamp && eventEndDay(e, at) >= stamp && !VACATION_RE.test(titleOf(e)));
    if (on.length) out.eventDays.push(`${shortLabel(t)} ${[...new Set(on.map(titleOf))].slice(0, 2).join("·")}`);
    else out.clear += 1;
  }
  return out;
};

/** 요청에 수업 이름의 낱말이 가장 많이 나오는 수업만("2학년 과학"이면 "2학년 국어"보다 "2학년 과학"). 하나도 안 맞으면 전부. */
export const pickCourses = (courses = [], message = "") => {
  const text = String(message || "").replace(/\s+/g, "");
  const scored = courses.map((c) => ({
    c,
    n: [...new Set(String(c?.classTitle || "").split(/[\s()[\]·,-]+/).filter((w) => w.length >= 2))].filter((w) => text.includes(w)).length,
  }));
  const best = Math.max(0, ...scored.map(({ n }) => n));
  return best ? scored.filter(({ n }) => n === best).map(({ c }) => c) : courses;
};

/**
 * 도구 요약에 넣을 한 줄. 셀 것이 없으면 "".
 * @param {object[]} courses 내가 가르치는 수업(time 포함)
 * @param {{ message: string, today: number, events: object[], seasonEnd: string }} input
 */
export const remainingClassesLine = (courses = [], { message = "", today, events = [], seasonEnd = "", at = undefined } = {}) => {
  const list = pickCourses((courses || []).filter((c) => (c?.time || []).length), message).slice(0, 6);
  if (!list.length || today == null) return "";
  const once = events.filter((e) => !e?.recurrence?.type || e.recurrence.type === "none");
  const start = rangeStart(message, once, today, at);
  const end = rangeEnd(once, start.t, seasonEnd, at);
  if (!end) return "";
  if (end.t < start.t) return `남은 수업(코드로 셈): ${end.basis}${particle(end.basis, "으로/로")} 보면 ${shortLabel(start.t)} 뒤로 남은 수업 날이 없습니다.`;
  const parts = list.map((c) => {
    const n = countMeetings(c, start.t, end.t, once, at);
    const extra = [
      n.first != null ? `첫 수업 ${shortLabel(n.first)}, 마지막 ${shortLabel(n.last)}` : "",
      n.periods > n.total ? `교시로는 ${n.periods}교시` : "",
      n.eventDays.length ? `그중 학교 행사와 겹치는 날 ${n.eventDays.length}번(${n.eventDays.slice(0, 4).join(", ")})` : "",
      n.holidays.length ? `공휴일로 빠진 날 ${n.holidays.join(", ")}` : "",
    ].filter(Boolean);
    return `${c.classTitle}${c.when ? `(${c.when})` : ""} ${n.total}번${extra.length ? `, ${extra.join(", ")}` : ""}`;
  });
  let first = start.t;
  while ([0, 6].includes(new Date(first).getUTCDay())) first += DAY_MS;
  const from = `${shortLabel(first)}${start.after ? `, ${start.after} 뒤 첫 평일` : ""}`;
  return (
    `남은 수업(코드로 셈, ${from}부터 ${end.basis}): ${parts.join(" / ")}. ` +
    "설·추석 같은 음력 휴일과 학교 일정에 없는 휴업일은 빼지 못했습니다. " +
    "이 기준을 한 줄로 밝히고 횟수와 요청한 계획까지 바로 주세요. 방학 날짜가 다르면 알려 달라고만 덧붙이세요."
  );
};

/** 학기 끝 날짜("YYYY-MM-DD"). ctx.season에 있으면 그것, 없으면 DB. 실패하면 "". */
export const loadSeasonEnd = async (ctx) => {
  if (ctx?.season?.period?.end) return String(ctx.season.period.end);
  if (ctx?.loadSeason) return String((await ctx.loadSeason())?.period?.end || "");
  const seasonId = String(ctx?.seasonId || ctx?.season?._id || "");
  if (!/^[a-f0-9]{24}$/i.test(seasonId) || !conn[ctx.academyId]) return "";
  const season = await Season(ctx.academyId).findById(seasonId).select("period").lean();
  return String(season?.period?.end || "");
};

/** 두 날 사이의 학교 행사. 학교 일정 도구는 한 번에 40건까지라 되풀이 일과에 잘리지 않게 한 주씩 읽는다. */
export const readSchoolEvents = async (ctx, from, last) => {
  const load = ctx.listSchoolEvents || listSchoolCalendarEvents;
  const events = new Map();
  for (let t = from; t <= last; t += CHUNK_DAYS * DAY_MS) {
    const end = new Date(wallDateTime(stampOf(t + CHUNK_DAYS * DAY_MS), "00:00", ctx).getTime() - 1);
    const rows = (await load(ctx.academyId, ctx.school._id, wallDateTime(stampOf(t), "00:00", ctx), end, zoneOpt(ctx))) || [];
    for (const e of rows) {
      const key = `${e?._id || ""}|${titleOf(e)}|${eventStartDay(e, ctx)}`;
      if (!events.has(key)) events.set(key, e);
    }
  }
  return [...events.values()];
};

/**
 * 오늘부터 학기 끝까지 학교 행사를 읽어 남은 수업 줄을 만든다. 요청이 남은 수업을 묻지 않으면 "".
 */
export const loadRemainingClassesLine = async (ctx, courses, message, now = new Date(), season = null) => {
  if (!asksRemaining(message)) return "";
  const schoolId = ctx?.school?._id;
  if (!ctx?.academyId || !schoolId) return "";
  if (!ctx.listSchoolEvents && !conn[ctx.academyId]) return "";
  try {
    const seasonEnd = season?.period?.end ? String(season.period.end) : await loadSeasonEnd(ctx);
    const today = kstToday(now, zoneFrom(ctx));
    const last = Math.min(tOf(seasonEnd) ?? today + 92 * DAY_MS, today + MAX_DAYS * DAY_MS);
    const events = await readSchoolEvents(ctx, today, last);
    return remainingClassesLine(courses, { message, today, events, seasonEnd, at: ctx });
  } catch (err) {
    logger.error(`alter remaining classes: ${err.message}`);
    return "";
  }
};
