/**
 * School calendar events in a date range. Not personal calendars.
 * 기간과 결과 시각은 개인 일정 도구(get_my_calendar)와 같은 규칙으로 한국 시간이다.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { clip, compact } from "../lib/compact.js";
import { gateTeacher } from "../lib/readGate.js";
import { listSchoolCalendarEvents } from "../lib/schoolCalendar.js";
import { rangeError, readRangeLabel, seoulRangeEdge, seoulStamp, zoneOpt } from "../lib/wallTime.js";
import { say } from "../../core/say.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SPAN_MS = 92 * DAY_MS;

const REPEAT_LABEL = { daily: "매일", weekly: "매주", monthly: "매달" };

const project = (at) => (event) =>
  compact({
    title: clip(event?.title, 80),
    start: seoulStamp(event?.start, event?.isAllDay === true, at),
    end: seoulStamp(event?.end, event?.isAllDay === true, at),
    allDay: event?.isAllDay === true ? true : undefined,
    // 되풀이 일정(매일 묵상, 매주 예배)인지 알려 준다. 모르면 모델이 일과와 행사를 한데 늘어놓는다(2026-12-11 측정).
    repeats: REPEAT_LABEL[event?.recurrence?.type],
  });

/**
 * 되풀이 일과(묵상·예배·점심)와 따로 잡힌 행사를 나눈다.
 * 3차 측정(2026-12-11): 요약에 되풀이 수만 세어 주자 모델은 여전히 일과 5건을 행사처럼 늘어놓았고,
 * 단계에는 "(repeats)"가 보였다. 데이터 모양을 답 모양(행사 먼저, 일과는 묶어서)과 같게 만든다.
 */
export const splitCalendar = (items = []) => {
  const events = [];
  const routine = new Map();
  for (const item of items) {
    if (!item.repeats) {
      events.push(item);
      continue;
    }
    const key = `${item.title}|${item.repeats}`;
    if (!routine.has(key)) routine.set(key, { title: item.title, repeats: item.repeats, times: [] });
    routine.get(key).times.push(item.start);
  }
  return { events, routine: [...routine.values()] };
};

/** 모델용 요약: 행사 먼저, 일과는 묶어서 말하게 한다. */
export const calendarSummary = (items = []) => {
  if (!items.length) return "학교 일정 없음";
  const { events, routine } = splitCalendar(items);
  if (!routine.length) return `학교 일정 ${items.length}건`;
  const eventsPart = events.length ? `따로 잡힌 행사 ${events.length}건(events)` : "따로 잡힌 행사 없음";
  return `${eventsPart}. 되풀이 일과 ${routine.length}가지(routine)는 행사 뒤에 한 줄로 묶어 말하세요.`;
};

/** 화면 단계 문구. */
export const calendarDisplay = (items = []) => {
  if (!items.length) return say("say.display.schoolEventsNone").text;
  const { events, routine } = splitCalendar(items);
  return (routine.length ? say("say.display.schoolEventsRoutine", { n: events.length, routine: routine.length }) : say("say.display.schoolEvents", { n: items.length })).text;
};

export default defineTool({
  name: "get_calendar", mcp: "read", studentData: false,
  label: "학교 일정",
  description: "이 학교의 학교 일정을 기간(start~end, YYYY-MM-DD)으로 읽습니다. 개인 일정은 포함하지 않습니다.",
  input: z
    .object({
      start: z.string(),
      end: z.string(),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "학교 일정만 물을 때 get_calendar(start·end는 YYYY-MM-DD, 하루면 같은 날짜, 92일 이내).",
    "개인 일정과 다른 학교 일정은 이 도구에 없습니다.",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, events: [] };
    const start = seoulRangeEdge(rawArgs.start, "start", ctx);
    const end = seoulRangeEdge(rawArgs.end, "end", ctx);
    if (!start || !end || end < start) {
      return { summary: "날짜가 올바르지 않습니다.", error: rangeError(ctx), events: [] };
    }
    if (end.getTime() - start.getTime() > MAX_SPAN_MS) {
      return {
        summary: "기간은 92일 이내여야 합니다.",
        error: "기간은 92일 이내여야 합니다.",
        events: [],
      };
    }
    const schoolId = ctx.school?._id;
    if (!ctx.academyId || !schoolId) {
      return { summary: "학교 정보가 없습니다.", error: "학교 정보가 없습니다.", events: [] };
    }
    try {
      const load = ctx.listSchoolEvents || listSchoolCalendarEvents;
      const events = await load(ctx.academyId, schoolId, start, end, zoneOpt(ctx));
      const items = (events || []).map(project(ctx));
      const split = splitCalendar(items);
      return compact({
        summary: items.length ? calendarSummary(items) : `${readRangeLabel(start, end, ctx)} ${calendarSummary(items)}`,
        display: calendarDisplay(items),
        count: items.length,
        events: split.events,
        routine: split.routine.length ? split.routine : undefined,
      });
    } catch (err) {
      logger.error(`alter get_calendar: ${err.message}`);
      return { summary: "일정을 불러오지 못했습니다.", error: "일정을 불러오지 못했습니다.", events: [] };
    }
  },
});
