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
import { wallDateTime, wallParts, wallStamp, zoneOpt } from "./wallTime.js";
import { eventPhrase } from "./dateEvents.js";
import { quoteWith } from "../../core/particle.js";
import { say, sayAs, sayJoin } from "../../core/say.js";

const SHOWN = 3;
export const NO_CLASH = ` ${say("say.note.noClash").text}`;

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
export const clashLine = (events = [], at = undefined) => {
  if (!events.length) return "";
  const shown = events
    .slice(0, SHOWN)
    .map((event) => `「${String(event.title || "일정").slice(0, 40)}」(${wallParts(event.start, at).time}~${wallParts(event.end, at).time})`)
    .join(", ");
  const rest = events.length > SHOWN ? ` 외 ${events.length - SHOWN}건` : "";
  // 글은 그대로, 종류와 값(목록·남은 수)은 옆에(core/say.js) — 다른 언어 화면이 겹침을 그 언어로 알린다.
  return sayAs(` 이 시간과 겹치는 일정: ${shown}${rest}.`, rest ? "say.note.clashMore" : "say.note.clash", { list: shown, ...(rest ? { n: events.length - SHOWN } : {}) }).text;
};

const squash = (text) => String(text || "").replace(/[\s()（）\[\]·,]/g, "");

/**
 * 겹치는 일정 가운데 이름이 비슷한 것(한쪽 이름이 다른 쪽에 들어 있음). 같은 일을 두 번 넣으려는 경우가 많다.
 * 2026-12-12 재측정: "월요일 4시에 학부모 상담"을 넣는 카드가 16:20 「학부모 상담(홍길동03 학부모)」과
 * 겹친다고만 적고, 이미 잡힌 그 상담일 수 있다는 말은 없었다. 제목 비교는 코드가 하고 카드에 적는다.
 */
export const similarLine = (events = [], title = "") => {
  const mine = squash(title);
  if (mine.length < 2) return "";
  const like = events.find((event) => {
    const other = squash(event?.title);
    return other.length >= 2 && (other.includes(mine) || mine.includes(other));
  });
  if (!like) return "";
  const text = ` 이 가운데 ${quoteWith(String(like.title).slice(0, 40), "은/는")} 이름이 비슷해 같은 일정일 수 있습니다. 같은 일정이면 새로 넣지 말고 그 일정의 시각을 고치면 됩니다.`;
  return sayAs(text, "say.note.similar", { title: String(like.title).slice(0, 40) }).text;
};

const dayOf = (e, at) => ({
  from: (wallStamp(e?.start, e?.isAllDay === true, at) || "").slice(0, 10),
  to: (wallStamp(e?.end, e?.isAllDay === true, at) || wallStamp(e?.start, e?.isAllDay === true, at) || "").slice(0, 10),
});

/**
 * 그날을 덮는 학교 종일·여러 날 행사(기말고사, 체험학습 등) 한 문장. 시각 겹침과 따로 본다.
 * 2026-12-12 재측정: "다음 주 수요일 방과 후 보충수업"을 기말고사 첫날(12월 16일)에 넣는 카드를 만들면서
 * 시험 기간이라는 말이 없었다. 종일 일정은 시각 겹침에서 빠지므로 날 단위로 따로 적는다.
 * @param {object[]} events 학교 일정
 * @param {string} day "YYYY-MM-DD"
 * @param {object[]} shown 이미 겹침 문장에 나온 일정(되풀이하지 않는다)
 */
export const dayEventsLine = (events = [], day = "", shown = [], at = undefined) => {
  if (!day) return "";
  const skip = new Set(shown);
  const byPhrase = new Map();
  for (const e of events || []) {
    if (!e || skip.has(e) || (e.recurrence?.type && e.recurrence.type !== "none")) continue;
    const { from, to } = dayOf(e, at);
    if (!from || from > day || to < day || (e.isAllDay !== true && from === to)) continue;
    const phrase = eventPhrase(e, at).slice(0, 40);
    if (!phrase || byPhrase.has(phrase)) continue;
    const title = String(e.title).trim().slice(0, 60);
    // 여러 날 행사는 날짜를 값으로 넘겨 화면이 그 언어로 적는다(글자로 넘기면 영어 카드에 「12월 16일」이 섞인다).
    byPhrase.set(phrase, from === to ? title : { key: "say.value.eventDays", params: { title, day: from, dayTo: to } });
  }
  const shownEvents = [...byPhrase].slice(0, 2);
  if (!shownEvents.length) return "";
  const list = shownEvents.map(([phrase]) => phrase).join(", ");
  const params = Object.assign({}, ...shownEvents.map(([, value], i) => ({ [`${i ? "other" : "list"}${typeof value === "string" ? "" : "Say"}`]: value })));
  return sayAs(` 이 날 학교 일정: ${list}.`, shownEvents.length > 1 ? "say.note.dayEventsTwo" : "say.note.dayEvents", params).text;
};

/**
 * 새 시간과 겹치는 내 일정(개인·수업)과 학교 일정을 찾아 카드 문장으로 준다.
 * 그날을 덮는 학교 종일·여러 날 행사는 종일 일정에도 적는다.
 * @param {object} ctx 도구 ctx (academyId, user, schoolId; 시험에서는 listPersonalEvents·listSchoolEvents)
 * @param {{ start: Date, end: Date, isAllDay?: boolean, excludeId?: string, title?: string }} slot
 */
const seasonOf = (ctx) => {
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  return { ...(seasonId ? { seasonId } : {}), ...zoneOpt(ctx) };
};

export const clashNote = async (ctx = {}, { start, end, isAllDay = false, excludeId = "", title = "" } = {}) => {
  if (!ctx.academyId || !ctx.user?._id) return "";
  try {
    const personal = ctx.listPersonalEvents || listPersonalCalendarEvents;
    const school = ctx.listSchoolEvents || listSchoolCalendarEvents;
    const schoolId = ctx.schoolId || ctx.school?._id;
    // 종일 일정의 start는 그날 UTC 자정이다. 시각 일정은 한국 날짜로 읽는다.
    const day = isAllDay ? new Date(start).toISOString().slice(0, 10) : wallParts(start, ctx).date;
    const dayStart = wallDateTime(day, "00:00", ctx) || start;
    const dayEnd = new Date((wallDateTime(day, "23:59", ctx) || end).getTime() + 59999);
    const [mine, shared] = await Promise.all([
      // 수업 시간표의 수업도 겹침에 든다(캘린더에 복사되지 않았어도, tools/lib/myClasses.js).
      isAllDay ? [] : personal(ctx.academyId, ctx.user._id, start, end, seasonOf(ctx)),
      schoolId ? school(ctx.academyId, schoolId, dayStart, dayEnd, zoneOpt(ctx)) : [],
    ]);
    if (isAllDay) return dayEventsLine(shared, day, [], ctx);
    const hits = overlapping([...(mine || []), ...(shared || [])], { start, end, excludeId });
    // 다 읽었는데 겹치는 일이 없으면 그렇다고 적는다. 본 것과 안 본 것이 카드에서 구분되게(2026-12-11 6번 재측정).
    return sayJoin([clashLine(hits, ctx) || NO_CLASH, similarLine(hits, title), dayEventsLine(shared, day, hits, ctx)]);
  } catch (err) {
    logger.error(`alter time clash: ${err.message}`);
    return "";
  }
};
