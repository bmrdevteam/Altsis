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
import { RANGE_ERROR, seoulRangeEdge, seoulStamp } from "../lib/wallTime.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SPAN_MS = 92 * DAY_MS;

const REPEAT_LABEL = { daily: "매일", weekly: "매주", monthly: "매달" };

const project = (event) =>
  compact({
    title: clip(event?.title, 80),
    start: seoulStamp(event?.start, event?.isAllDay === true),
    end: seoulStamp(event?.end, event?.isAllDay === true),
    allDay: event?.isAllDay === true ? true : undefined,
    // 되풀이 일정(매일 묵상, 매주 예배)인지 알려 준다. 모르면 모델이 일과와 행사를 한데 늘어놓는다(2026-12-11 측정).
    repeats: REPEAT_LABEL[event?.recurrence?.type],
  });

/** 일정 수 요약. 되풀이 일정과 그 밖의 행사를 나눠 센다. */
export const calendarSummary = (items = []) => {
  if (!items.length) return "학교 일정 없음";
  const routine = new Set(items.filter((item) => item.repeats).map((item) => item.title));
  const once = items.filter((item) => !item.repeats).length;
  if (!routine.size) return `학교 일정 ${items.length}건`;
  return `학교 일정 ${items.length}건: 되풀이 일정 ${routine.size}가지(repeats), 그 밖의 일정 ${once}건`;
};

export default defineTool({
  name: "get_calendar",
  label: "학교 일정",
  description: "이 학교의 학교 일정을 기간(start~end, YYYY-MM-DD, 한국 시간)으로 읽습니다. 개인 일정은 포함하지 않습니다.",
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
    "학교 일정만 물을 때 get_calendar(start·end는 YYYY-MM-DD, 하루면 같은 날짜, 92일 이내). 내 일정은 get_my_calendar가 있으면 그것 하나로 보세요. 검색으로 일정을 찾지 마세요.",
    "개인 일정과 다른 학교 일정은 이 도구에 없습니다. 없는 행사는 만들지 마세요.",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, events: [] };
    const start = seoulRangeEdge(rawArgs.start, "start");
    const end = seoulRangeEdge(rawArgs.end, "end");
    if (!start || !end || end < start) {
      return { summary: "날짜가 올바르지 않습니다.", error: RANGE_ERROR, events: [] };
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
      const events = await load(ctx.academyId, schoolId, start, end);
      const items = (events || []).map(project);
      return {
        summary: calendarSummary(items),
        count: items.length,
        events: items,
      };
    } catch (err) {
      logger.error(`alter get_calendar: ${err.message}`);
      return { summary: "일정을 불러오지 못했습니다.", error: "일정을 불러오지 못했습니다.", events: [] };
    }
  },
});
