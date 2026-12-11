/**
 * 본인 개인 캘린더에 일정 하나를 만든다. 확인 카드를 누른 뒤에만 저장한다.
 * 학교 일정과 다른 사람의 캘린더에는 쓰지 않는다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { createPersonalCalendarEvent } from "../../../services/personalPlannerWrites.js";
import { defineTool } from "../defineTool.js";
import { listPersonalCalendarEvents } from "../lib/personalCalendar.js";
import { clashNote } from "../lib/timeClash.js";
import { schoolTimeFill } from "../lib/afterSchool.js";
import { lengthWords, saidEndTime } from "../../core/endWords.js";
import { logger } from "../../../log/logger.js";
import { allDayDate, allDayLabel, DATE_RE, MEMO_MAX, memoNote, seoulDateTime, seoulLabel, TIME_RE } from "../lib/wallTime.js";

const input = z
  .object({
    title: z.string().trim().min(1, "일정 제목이 필요합니다.").max(100, "일정 제목은 100자까지입니다."),
    date: z.string().regex(DATE_RE, "날짜는 YYYY-MM-DD 형식입니다."),
    startTime: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다.").optional(),
    endTime: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다.").optional(),
    memo: z.string().max(MEMO_MAX, `메모는 ${MEMO_MAX}자까지입니다.`).optional(),
    // 시각은 코드가 학교 시간표 양식에서 채운다(lib/afterSchool.js schoolTimeFill).
    timeWord: z.string().trim().max(20).optional().describe("시각 대신 말한 학교 시간(점심시간·방과 후·5교시)"),
  })
  .strict();

/** 저장할 값. 날짜가 틀리면 사용자에게 보일 문구를 돌려준다. */
const plan = ({ title, date, startTime, endTime, memo }) => {
  if (!startTime) {
    if (endTime) return { error: "INVALID_INPUT", summary: "끝 시각만 있고 시작 시각이 없습니다." };
    const day = allDayDate(date);
    if (!day) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
    return { title, start: day, end: day, isAllDay: true, description: memo || "", label: `${allDayLabel(day)} 종일` };
  }
  const start = seoulDateTime(date, startTime);
  if (!start) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
  const end = endTime ? seoulDateTime(date, endTime) : new Date(start.getTime() + 60 * 60 * 1000);
  if (end <= start) return { error: "INVALID_INPUT", summary: "끝 시각이 시작 시각보다 늦어야 합니다." };
  return {
    title,
    start,
    end,
    isAllDay: false,
    description: memo || "",
    label: `${seoulLabel(start)} ~ ${endTime || seoulLabel(end).slice(-5)}`,
  };
};

/**
 * 사용자가 끝 시각을 말하지 않았는데 카드에 끝 시각이 잡혔으면 모델에게 알리는 한 줄(카드에는 싣지 않는다).
 * 2026-12-12 재측정: 이 사실을 답 뒤에 코드가 덧붙여 "다르면 알려 주세요"가 두 번 나왔다. 답을 쓰는 모델이
 * 처음부터 알고 함께 말하게 한다. 학교 시간표 양식에서 끝 시각을 가져왔으면 그것은 출처가 있는 값이라 뺀다.
 */
const guessedEnd = (ctx, next, after) => {
  if (next.isAllDay || after?.endTime || saidEndTime(ctx?.userMessage)) return "";
  const minutes = Math.round((next.end.getTime() - next.start.getTime()) / 60000);
  if (minutes <= 0) return "";
  return `「${next.title}」 끝 시각은 사용자가 말하지 않아 ${lengthWords(minutes)}(${next.label.slice(-5)}까지)으로 잡았습니다. 답에서 이 길이를 말하고, 다르면 끝 시각을 알려 달라고 하세요.`;
};

const sameTitle = (a, b) => String(a || "").replace(/\s+/g, " ").trim() === String(b || "").replace(/\s+/g, " ").trim();

/** 같은 시각에 같은 이름의 본인 일정이 이미 있으면 카드에 알린다. 못 읽으면 알리지 않는다. */
export const DUPLICATE_NOTE = " 같은 시각에 같은 이름의 개인 일정이 이미 있습니다. 한 번 더 넣으려면 카드를 누르세요.";

const hasSameEvent = async (ctx, next) => {
  if (!ctx?.academyId || !ctx?.user?._id) return false;
  try {
    const load = ctx.listPersonalEvents || listPersonalCalendarEvents;
    const events = await load(ctx.academyId, ctx.user._id, next.start, next.end);
    return (events || []).some(
      (event) =>
        sameTitle(event.title, next.title) &&
        (next.isAllDay
          ? event.isAllDay === true
          : event.isAllDay !== true && new Date(event.start).getTime() === next.start.getTime())
    );
  } catch (err) {
    logger.error(`alter create_calendar_event duplicate check: ${err.message}`);
    return false;
  }
};

const createCalendarEvent = defineTool({
  name: "create_calendar_event",
  label: "개인 일정 추가",
  description:
    "본인 개인 캘린더에 일정을 추가합니다. 확인 카드를 만들고, 누르면 저장합니다.",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    // 본인 일정만 다루므로 학생 모드에서도 쓴다.
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
  },
  promptHints: [
    "본인 일정은 create_calendar_event, 본인 알림은 create_reminder. 날짜 YYYY-MM-DD, 시각 한국 시간 HH:mm, 내일 같은 말은 지금 시각으로 계산. 시각 없는 일정은 종일.",
    "두 도구는 확인 카드만 만듭니다. 저장했다고 말하지 말고 카드를 누르면 저장된다고 하세요. 학교 일정과 남의 일정·알림은 못 만듭니다.",
  ],
  include: () => true,
  async propose(ctx, input) {
    let data = input;
    const first = plan(data);
    if (first.error) return first;
    // "점심시간", "방과 후", "5교시"처럼 학교 시간 말로 부른 일정은 학교 시간표 양식의 시각을 코드가 채운다.
    const after = await schoolTimeFill(ctx, data);
    if (after && !after.startTime) return { error: "NEEDS_TIME", summary: after.summary, ...(after.redo ? { redo: true } : {}) };
    const { timeWord: _word, ...rest } = data;
    data = rest;
    if (after) {
      data = { ...data, startTime: after.startTime, ...(after.endTime ? { endTime: after.endTime } : {}) };
      if (after.dropMemo) delete data.memo;
    }
    const next = plan(data);
    if (next.error) return next;
    const duplicate = (await hasSameEvent(ctx, next)) ? DUPLICATE_NOTE : "";
    // 같은 일정을 또 넣는 경우는 중복 문장이 이미 말하므로 겹침은 적지 않는다.
    const clash = duplicate ? "" : await clashNote(ctx, { start: next.start, end: next.end, isAllDay: next.isAllDay, title: next.title });
    const summary = `개인 일정 「${next.title}」 (${next.label})을 추가합니다.${after ? after.card : ""}${memoNote(data.memo)}${duplicate}${clash}`;
    const notes = [after?.summary, guessedEnd(ctx, next, after)].filter(Boolean).join(" ");
    if (after) return { summary, input: data, ...(notes ? { followUp: notes } : {}) };
    return notes ? { summary, followUp: notes } : { summary };
  },
  async commit(ctx, data) {
    const next = plan(data);
    if (next.error) throw new AlterError("INVALID_INPUT", 400, next.summary);
    if (!ctx.schoolId) throw new AlterError("NOT_FOUND", 404, "학교를 찾을 수 없어 일정을 만들지 못했습니다.");
    await createPersonalCalendarEvent({
      academyId: ctx.academyId,
      user: ctx.user,
      schoolId: ctx.schoolId,
      title: next.title,
      start: next.start,
      end: next.end,
      isAllDay: next.isAllDay,
      description: next.description,
    });
    return { summary: `개인 일정 「${next.title}」 (${next.label})을 추가했습니다.` };
  },
});

export default createCalendarEvent;
