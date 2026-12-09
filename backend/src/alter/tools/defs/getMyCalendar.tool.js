/**
 * 본인 개인 일정을 기간으로 읽는다. 고치거나 지울 때 쓸 id를 함께 준다.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { isEditablePersonalEvent } from "../../../services/personalPlannerWrites.js";
import { defineTool } from "../defineTool.js";
import { clip, compact } from "../lib/compact.js";
import { allDayParts, DATE_RE, seoulDateTime, seoulParts } from "../lib/wallTime.js";
import { listPersonalCalendarEvents } from "../lib/personalCalendar.js";
import { gateSelf } from "../lib/readGate.js";
import { notInEvent } from "../lib/chatOnly.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SPAN_MS = 92 * DAY_MS;

/** 날짜만 오면 한국 시간 그날 0시(시작) 또는 그날 끝(끝)으로 읽는다. 시각이 있으면 그대로. */
const parseDate = (value, edge) => {
  const text = String(value || "").trim();
  if (!text || text.length > 40) return null;
  if (DATE_RE.test(text)) {
    const day = seoulDateTime(text, "00:00");
    if (!day) return null;
    return edge === "end" ? new Date(day.getTime() + DAY_MS - 1) : day;
  }
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** 수정 도구가 받는 형식과 같게 한국 시간으로 보여 준다. 종일은 날짜만. */
const localTime = (value, allDay) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  if (allDay) return allDayParts(date);
  const { date: day, time } = seoulParts(date);
  return `${day} ${time}`;
};

const project = (user) => (event) => {
  const recurring = !!event?.recurrence?.type && event.recurrence.type !== "none";
  return compact({
    id: String(event?._id || ""),
    title: clip(event?.title, 80),
    start: localTime(event?.start, event?.isAllDay === true),
    end: localTime(event?.end, event?.isAllDay === true),
    allDay: event?.isAllDay === true ? true : undefined,
    memo: clip(event?.description, 120) || undefined,
    recurring: recurring ? event.recurrence.type : undefined,
    synced: isEditablePersonalEvent(event, user) ? undefined : true,
  });
};

export default defineTool({
  name: "get_my_calendar",
  label: "내 개인 일정",
  description: "본인 개인 일정을 기간으로 읽습니다. 수정·삭제에 쓸 id가 나옵니다.",
  input: z.object({ start: z.string(), end: z.string() }).strict(),
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "본인 개인 일정은 get_my_calendar(92일 이내, 시각은 한국 시간). synced=true는 자동 동기화 일정이라 못 고치니 캘린더 화면을 안내하세요.",
  ],
  include: notInEvent,
  async handler(ctx, rawArgs = {}) {
    const gate = await gateSelf(ctx);
    if (!gate.ok) return { ...gate.error, events: [] };
    const start = parseDate(rawArgs.start, "start");
    const end = parseDate(rawArgs.end, "end");
    if (!start || !end || end < start) {
      return { summary: "날짜가 올바르지 않습니다.", error: "날짜가 올바르지 않습니다.", events: [] };
    }
    if (end.getTime() - start.getTime() > MAX_SPAN_MS) {
      return { summary: "기간은 92일 이내여야 합니다.", error: "기간은 92일 이내여야 합니다.", events: [] };
    }
    if (!ctx.academyId || !ctx.user?._id) {
      return { summary: "사용자 정보가 없습니다.", error: "사용자 정보가 없습니다.", events: [] };
    }
    try {
      const load = ctx.listPersonalEvents || listPersonalCalendarEvents;
      const events = await load(ctx.academyId, ctx.user._id, start, end);
      const items = (events || []).map(project(ctx.user));
      return {
        summary: items.length ? `개인 일정 ${items.length}건` : "개인 일정 없음",
        count: items.length,
        events: items,
      };
    } catch (err) {
      logger.error(`alter get_my_calendar: ${err.message}`);
      return { summary: "일정을 불러오지 못했습니다.", error: "일정을 불러오지 못했습니다.", events: [] };
    }
  },
});
