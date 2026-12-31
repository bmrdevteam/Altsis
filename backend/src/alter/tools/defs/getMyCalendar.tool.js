/**
 * 본인 일정을 기간으로 읽는다. 개인 일정(수업 동기화 포함)과, 교사라면 이 학교의 학교 일정을
 * 한 번에 합쳐 시간순으로 돌려준다. 고치거나 지울 때 쓸 id는 본인 개인 일정에만 붙는다.
 *
 * 100건 테스트(A04·A12·A14·M02)에서 모델이 개인·학교 도구 중 하나만 불러 일정을 빠뜨렸다.
 * 그래서 "내 일정"은 이 도구 하나로 끝나게 한다.
 */

import { shownAs } from "../../core/sayLine.js";
import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { isEditablePersonalEvent } from "../../../services/personalPlannerWrites.js";
import { defineTool } from "../defineTool.js";
import { clip, compact } from "../lib/compact.js";
import { rangeError, readRangeLabel, wallParts, wallRangeEdge, wallStamp, zoneOpt } from "../lib/wallTime.js";
import { agendaByDay, byDayLines, daysBetween, hasMultiDay, lessonsLine } from "../lib/dayAgenda.js";
import { listPersonalCalendarEvents } from "../lib/personalCalendar.js";
import { listSchoolCalendarEvents } from "../lib/schoolCalendar.js";
import { gateSelf, isStudentCtx } from "../lib/readGate.js";
import { notInEvent } from "../lib/chatOnly.js";
import { isRecurring, repeatLabel } from "../lib/eventRepeat.js";
import { writableEventScope } from "../../policy/calendarAccess.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SPAN_MS = 92 * DAY_MS;
// 제목으로 찾을 때는 DB가 제목으로 거르므로 넓게 본다. 「'Alter 수정 테스트' 일정 삭제해 줘」처럼 날짜 없이 이름만 주면
// 모델이 넓은 기간으로 찾다가 92일 제한에 걸려 삭제를 못 했다(#912).
export const TITLE_MAX_SPAN_DAYS = 366;
const TITLE_MAX_SPAN_MS = TITLE_MAX_SPAN_DAYS * DAY_MS;
const SPAN_ERROR = `기간은 92일 이내여야 합니다. 날짜를 모르는 일정을 제목으로 찾을 때는 title을 넣으면 ${TITLE_MAX_SPAN_DAYS}일까지 한 번에 찾습니다.`;
const TITLE_SPAN_ERROR = `제목으로 찾는 기간은 ${TITLE_MAX_SPAN_DAYS}일 이내여야 합니다. 오늘 앞뒤로 기간을 좁혀 다시 찾으세요.`;
const CLASS_SOURCES = new Set(["enrollment", "syllabus"]);

/** 개인 일정 한 건. 수업에서 동기화된 일정은 kind=class. */
const projectPersonal = (user, at) => (event) => {
  const recurring = isRecurring(event);
  return compact({
    id: event?.fromTimetable ? undefined : String(event?._id || ""),
    kind: CLASS_SOURCES.has(event?.sourceType) ? "class" : "personal",
    title: clip(event?.title, 80),
    start: wallStamp(event?.start, event?.isAllDay === true, at),
    end: wallStamp(event?.end, event?.isAllDay === true, at),
    allDay: event?.isAllDay === true ? true : undefined,
    memo: clip(event?.description, 120) || undefined,
    // "매주 월·수, 2027년 2월 26일 (금)까지": 반복을 고칠 때 지금 값을 모델이 셈하지 않고 읽는다.
    recurring: recurring ? repeatLabel(event.recurrence, event.start, at) || event.recurrence.type : undefined,
    synced: isEditablePersonalEvent(event, user) ? undefined : true,
    sortKey: new Date(event?.start).getTime(),
  });
};

/** 학교 일정 한 건. 학교 관리자에게만 고치기·지우기용 id를 준다(policy/calendarAccess.js와 같은 판정). */
const projectSchool = (user, schoolId, at) => (event) =>
  compact({
    id: writableEventScope(event, user, schoolId) === "school" ? String(event?._id || "") : undefined,
    kind: "school",
    title: clip(event?.title, 80),
    start: wallStamp(event?.start, event?.isAllDay === true, at),
    end: wallStamp(event?.end, event?.isAllDay === true, at),
    allDay: event?.isAllDay === true ? true : undefined,
    recurring: isRecurring(event) ? repeatLabel(event.recurrence, event.start, at) || undefined : undefined,
    sortKey: new Date(event?.start).getTime(),
  });

/** 시간순으로 합치고 정렬용 키를 뗀다. */
export const mergeAgenda = (personal, school) =>
  [...personal, ...school]
    .sort((a, b) => (a.sortKey || 0) - (b.sortKey || 0))
    .map(({ sortKey, ...rest }) => rest);

const countLine = (items) => {
  const n = (kind) => items.filter((item) => item.kind === kind).length;
  const parts = [
    ["개인", n("personal")],
    ["수업", n("class")],
    ["학교", n("school")],
  ]
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} ${count}`);
  // 글은 그대로이고, 다른 언어 화면용 종류만 붙인다(없는 갈래도 0으로 싣는다).
  return items.length ? shownAs(`일정 ${items.length}건(${parts.join(", ")})`, "read.events", { n: items.length, personal: n("personal"), course: n("class"), school: n("school") }) : "일정 없음";
};

const BY_DAY_MAX = 31;

/**
 * 기간이 여러 날이거나 여러 날 걸친 일정이 있으면 날짜별 줄을 붙인다. 날짜 칸은 코드가 채운다
 * (2026-12-11 하루 평가: 12/16~18 기말고사가 주간 표에서 목요일에 빠짐).
 */
export const calendarByDay = (items, from, to) => {
  const span = daysBetween(from, to);
  if (span == null || span > BY_DAY_MAX - 1) return "";
  if (span < 1 && !hasMultiDay(items)) return "";
  return byDayLines(agendaByDay(items, from, to));
};

export default defineTool({
  name: "get_my_calendar", mcp: "read", studentData: false,
  label: "내 일정",
  description:
    "본인 일정(개인·수업, 교사는 학교 일정도)을 기간으로 시간순으로 읽습니다. title을 주면 그 제목의 일정만 찾습니다. 고칠 수 있는 일정에 수정·삭제용 id가 붙습니다.",
  input: z
    .object({
      start: z.string(),
      end: z.string(),
      title: z.string().trim().min(1).max(80).optional().describe("제목으로 찾기(사용자가 말한 제목, 일부도 됨). 고치거나 지울 일정을 제목으로 말하면 이것으로 찾기"),
    })
    .strict(),
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "내 일정 질문은 get_my_calendar 한 번이면 됩니다(92일 이내). 개인·수업·학교(kind) 일정이 시간순으로 합쳐 나오니 get_calendar를 따로 부르지 말고 빠짐없이 말하세요. 첫 일정은 맨 앞 항목입니다.",
    "synced=true나 id 없는 일정은 못 고치니 캘린더 화면을 안내하세요.",
    "byDay가 있으면 날짜별 표·목록은 byDay를 그대로 따르세요. 여러 날 일정은 걸친 날마다 적혀 있습니다.",
  ],
  include: notInEvent,
  async handler(ctx, rawArgs = {}) {
    const gate = await gateSelf(ctx);
    if (!gate.ok) return { ...gate.error, events: [] };
    const start = wallRangeEdge(rawArgs.start, "start", ctx);
    const end = wallRangeEdge(rawArgs.end, "end", ctx);
    if (!start || !end || end < start) {
      return { summary: "날짜가 올바르지 않습니다.", error: rangeError(ctx), events: [] };
    }
    const titled = typeof rawArgs.title === "string" && rawArgs.title.trim() !== "";
    if (end.getTime() - start.getTime() > (titled ? TITLE_MAX_SPAN_MS : MAX_SPAN_MS)) {
      const message = titled ? TITLE_SPAN_ERROR : SPAN_ERROR;
      return { summary: message, error: message, events: [] };
    }
    if (!ctx.academyId || !ctx.user?._id) {
      return { summary: "사용자 정보가 없습니다.", error: "사용자 정보가 없습니다.", events: [] };
    }
    try {
      const loadPersonal = ctx.listPersonalEvents || listPersonalCalendarEvents;
      const loadSchool = ctx.listSchoolEvents || listSchoolCalendarEvents;
      const schoolId = ctx.school?._id;
      // 학교 일정은 get_calendar와 같은 교사 범위만 본다. gateSelf가 교사면 gateTeacher를 이미 통과시켰다.
      const withSchool = !isStudentCtx(ctx) && !!schoolId;
      const title = typeof rawArgs.title === "string" ? rawArgs.title.trim() : "";
      const seasonId = String(ctx.seasonId || ctx.season?._id || "");
      const options = { ...(title ? { title } : {}), ...(seasonId ? { seasonId } : {}), ...zoneOpt(ctx) };
      const [personal, school] = await Promise.all([
        loadPersonal(ctx.academyId, ctx.user._id, start, end, options),
        withSchool ? loadSchool(ctx.academyId, schoolId, start, end, options) : [],
      ]);
      // 상한에서 끊겼으면 그 사실을 적는다. 끊긴 목록에서 찾는 일정이 안 보인다고 "없다"고 답하지 않게(#802).
      const cut = [personal?.truncated && "개인·수업", school?.truncated && "학교"].filter(Boolean);
      const items = mergeAgenda(
        (personal || []).map(projectPersonal(ctx.user, ctx)),
        (school || []).map(projectSchool(ctx.user, schoolId, ctx))
      );
      const byDay = calendarByDay(items, wallParts(start, ctx).date, wallParts(end, ctx).date);
      const lessons = lessonsLine(items);
      const titleLine = title ? `「${title}」 제목으로 찾은 ` : "";
      const cutLine = cut.length
        ? `. 이 기간 ${cut.join("·")} 일정이 많아 앞쪽 일부만 읽었습니다(뒤쪽 날짜가 빠졌을 수 있음). 찾는 일정이 안 보이면 없다고 하지 말고 기간을 좁히거나 title로 다시 찾으세요`
        : "";
      const noHit = title && !items.length ? `. ${wallParts(start, ctx).date}~${wallParts(end, ctx).date}에 그 제목의 일정이 없습니다. 날짜를 모르면 기간을 넓혀(제목으로는 ${TITLE_MAX_SPAN_DAYS}일까지) 다시 찾으세요` : "";
      return {
        summary: `${titleLine}${items.length ? "" : `${readRangeLabel(start, end, ctx)} `}${countLine(items)}${cutLine}${noHit}`,
        ...(byDay ? { answerGuide: "날짜별로 보일 때는 byDay를 그대로 따르세요(여러 날 일정은 날마다 다시 적혀 있음)." } : {}),
        display: countLine(items),
        count: items.length,
        ...(cut.length ? { truncated: true } : {}),
        ...(byDay ? { byDay } : {}),
        ...(lessons ? { lessons: `${lessons}. 실제로 하는 수업을 물으면 시험·휴업·행사처럼 수업을 못 하는 일정과 겹친 수업은 더하지 말고 따로 적으세요.` } : {}),
        events: items,
      };
    } catch (err) {
      logger.error(`alter get_my_calendar: ${err.message}`);
      return { summary: "일정을 불러오지 못했습니다.", error: "일정을 불러오지 못했습니다.", events: [] };
    }
  },
});
