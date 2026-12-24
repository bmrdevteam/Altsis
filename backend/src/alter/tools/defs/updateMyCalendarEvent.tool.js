/**
 * 일정 하나를 고친다. 확인 카드를 누른 뒤에만 저장한다.
 * 본인이 직접 만든 개인 일정과, 학교 관리자라면 이 학교의 학교 일정(policy/calendarAccess.js).
 * 반복 일정은 반복 전체를 고친다. occurrence(회차 날짜)를 주면 그 회차만: 반복에서 그 회차를 빼고 고친 값으로 일정 한 건을 둔다(#762).
 * 동기화된 수업·메모 일정과 남의 일정은 고치지 않는다.
 * 저장은 캘린더 화면의 수정과 같은 컨트롤러로 한다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { CHANGED_SINCE_CARD, eventLabelWithRepeat, eventPin, isRecurring, planEventUpdate } from "../lib/personalEventPlan.js";
import { allDayParts, DATE_RE, MEMO_MAX, memoNote, seoulParts, TIME_RE, zoneFrom } from "../lib/wallTime.js";
import { planRepeat, repeatInput, weekendDaysOf } from "../lib/eventRepeat.js";
import { controllerUser, findWritableEvent, notWritableReason } from "../lib/eventAccess.js";
import { occurrenceOn } from "../../../utils/calendarRecurrence.js";
import { eventLabel } from "../lib/personalEventPlan.js";
import { callController } from "../lib/controllerCall.js";
import { loadSeasonEnd } from "../lib/remainingClasses.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { logger } from "../../../log/logger.js";
import { clashNote } from "../lib/timeClash.js";
import { notifyFollowUp } from "../lib/sharedAppointment.js";
import { readCalendarEvent, sameInstant } from "../lib/savedRead.js";
import { saidField, say, sayField, sayJoin } from "../../core/say.js";

export const EVENT_ID_RE = /^[a-f0-9]{24}$/;
export const NOT_EDITABLE =
  "본인이 직접 만든 개인 일정(학교 관리자는 학교 일정도)만 고치거나 지울 수 있습니다. get_my_calendar의 id를 쓰세요.";
export const SCOPE_WORD = { personal: "개인", school: "학교" };

const input = z
  .object({
    id: z.string().regex(EVENT_ID_RE, "일정 id가 올바르지 않습니다."),
    title: z.string().trim().min(1, "일정 제목이 비었습니다.").max(100, "일정 제목은 100자까지입니다.").optional(),
    date: z.string().regex(DATE_RE, "날짜는 YYYY-MM-DD 형식입니다.").optional(),
    endDate: z.string().regex(DATE_RE, "날짜는 YYYY-MM-DD 형식입니다.").optional().describe("여러 날 일정의 마지막 날(종료일만 바꿀 때도 이것만)"),
    startTime: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다.").optional(),
    endTime: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다.").optional(),
    allDay: z.boolean().optional(),
    memo: z.string().max(MEMO_MAX, `메모는 ${MEMO_MAX}자까지입니다.`).optional(),
    repeat: repeatInput.optional(),
    occurrence: z.string().regex(DATE_RE, "회차 날짜는 YYYY-MM-DD 형식입니다.").optional(),
    // 0은 일정 시작 알림, 그 밖은 리마인더(화면 선택지만), -1은 알림 끄기(lib/eventAlerts.js, #769).
    // null 대신 -1: 모델 공급자마다 anyOf(null) 스키마를 다르게 다룬다.
    remindBefore: z.number().int().min(-1).max(1440).optional().describe("알림 0시작·15·30·60·1440분 전·-1끄기"),
  })
  .strict();

const NOT_RECURRING_OCCURRENCE = "반복 일정이 아니어서 occurrence를 쓸 수 없습니다. occurrence 없이 바꿀 값만 넣으세요.";
const ONE_OCCURRENCE_ALERT = "알림은 반복 전체에만 바꿀 수 있습니다(캘린더 화면도 같습니다). 알림을 바꾸려면 occurrence를 빼세요.";
const NO_OCCURRENCE = "그 날짜에는 이 반복 일정의 회차가 없습니다. get_my_calendar로 회차 날짜를 확인하세요.";

/**
 * 반복 일정의 한 회차만 바꿀 때의 계획. 그 회차를 반복 없는 일정처럼 놓고 planEventUpdate로 바꾼다.
 * @returns {{ span, single, next } | { error, summary }}
 */
const planOccurrence = (event, data, at) => {
  if (!isRecurring(event)) return { error: "INVALID_INPUT", summary: NOT_RECURRING_OCCURRENCE };
  if (data.repeat) return { error: "INVALID_INPUT", summary: "한 회차만 바꿀 때는 반복(repeat)을 바꿀 수 없습니다. 반복 전체를 바꾸려면 occurrence를 빼세요." };
  if (data.remindBefore !== undefined) return { error: "INVALID_INPUT", summary: ONE_OCCURRENCE_ALERT };
  const span = occurrenceOn(event, data.occurrence, { zone: zoneFrom(at) });
  if (!span) return { error: "INVALID_INPUT", summary: NO_OCCURRENCE };
  const single = { title: event.title, description: event.description, isAllDay: event.isAllDay, start: span.start, end: span.end, recurrence: { type: "none" } };
  const { id, occurrence, ...change } = data;
  const next = planEventUpdate(single, { ...change, date: change.date ?? data.occurrence }, at);
  if (next.error) return next;
  return { span, single, next };
};

export const NOTHING_CHANGES = "지금 일정과 같아 바꿀 내용이 없습니다.";

/**
 * 카드 문구. 바뀌는 것만 적는다: 제목만 바꾸는데 일시까지 "바꾼다"고 적으면 무엇이 달라지는지 헷갈린다.
 * 바뀌는 것이 없으면 null.
 */
const describe = (event, next, scope) => {
  const changes = [];
  if (next.patch.title !== event.title) {
    changes.push(`제목을 「${next.patch.title}」${particle(next.patch.title, "으로/로")}`);
  }
  if (next.after !== next.before) changes.push(`${next.patch.recurrence ? "일시·반복을" : "일시를"} ${next.after}${particle(next.after, "으로/로")}`);
  if (next.alertAfter !== undefined && next.alertAfter !== next.alertBefore) changes.push(`알림을 ${next.alertAfter}${particle(next.alertAfter, "으로/로")}`);
  const memoChanged = next.patch.description !== String(event.description || "");
  if (!changes.length && !memoChanged) return null;
  // 메모는 저장될 내용을 전부 보인다(지우는 것이면 지운다고 적는다).
  const memo = memoChanged
    ? next.patch.description.trim()
      ? memoNote(next.patch.description)
      : " 메모는 지웁니다."
    : "";
  const what = changes.length ? `의 ${changes.join(", ")} 바꿉니다.` : "의 메모를 바꿉니다.";
  const whole = isRecurring(event) ? " 반복 전체가 바뀝니다." : "";
  return `${SCOPE_WORD[scope]} 일정 「${event.title}」 (${next.before})${what}${memo}${whole}`;
};

/**
 * 반복을 바꾸는데 끝 날짜를 말하지 않았으면 지금 반복의 끝 날짜, 없으면 학기 끝을 입력에 채운다.
 * 카드와 저장이 같은 값을 쓰게 propose에서 정한다.
 */
const fillRepeatEnd = async (ctx, event, data) => {
  if (!data.repeat || data.repeat.until) return { data };
  const kept = event.recurrence?.endDate ? allDayParts(new Date(event.recurrence.endDate), ctx) : "";
  let until = kept;
  if (!until) {
    try {
      until = String((await (ctx.loadSeasonEnd || loadSeasonEnd)(ctx)) || "").slice(0, 10);
    } catch (err) {
      logger.error(`alter update_my_calendar_event season end: ${err.message}`);
    }
  }
  const first = seoulParts(new Date(event.start), ctx).date;
  const check = planRepeat({ ...data.repeat, ...(until ? { until } : {}) }, first, "", ctx);
  if (check.error || !until) return { data };
  return {
    data: { ...data, repeat: { ...data.repeat, until } },
    note: `반복 끝 날짜는 사용자가 말하지 않아 ${kept ? "지금 반복의 끝" : "학기 끝"}(${until})으로 두었습니다. 답에서 이것을 말하세요.`,
  };
};

/** 한 회차만 바꾸는 카드. 원래 회차는 반복에서 빠진다는 것과 다른 회차는 그대로라는 것을 적는다. */
const proposeOccurrence = async (ctx, event, scope, data) => {
  const plan = planOccurrence(event, data, ctx);
  if (plan.error) return plan;
  const { single, next } = plan;
  const day = next.before;
  const changes = [];
  if (next.patch.title !== event.title) changes.push(`제목을 「${next.patch.title}」${particle(next.patch.title, "으로/로")}`);
  if (next.after !== next.before) changes.push(`일시를 ${next.after}${particle(next.after, "으로/로")}`);
  const memoChanged = next.patch.description !== String(event.description || "");
  if (!changes.length && !memoChanged) return { error: "INVALID_INPUT", summary: NOTHING_CHANGES };
  const what = changes.length ? `${changes.join(", ")} 바꿉니다.` : "메모를 바꿉니다.";
  const moved = next.after !== next.before;
  const clash = moved
    ? await clashNote(ctx, { start: next.patch.start, end: next.patch.end, isAllDay: next.patch.isAllDay, excludeId: event._id, title: next.patch.title })
    : "";
  const keep = say("say.note.occurrenceEdited").text;
  const changed = (before, after) => (before === after ? { value: after } : { value: after || "(비움)", before: before || "(없음)" });
  const card = {
    fields: [
      sayField("구분", say(scope === "school" ? "say.value.schoolEventOnce" : "say.value.personalEventOnce")),
      saidField({ label: "일정명", ...changed(event.title, next.patch.title) }),
      saidField({ label: "일시", ...changed(eventLabel(single, ctx), next.after) }),
      saidField({ label: "반복", value: eventLabelWithRepeat(event, ctx) }),
    ],
    note: sayJoin([keep, clash]).trim(),
  };
  const followUp = moved ? notifyFollowUp(event.title, "move") : "";
  return {
    summary: `${SCOPE_WORD[scope]} 반복 일정 「${event.title}」의 ${day} 회차만 ${what} ${keep}${clash}`,
    card,
    pin: eventPin(event, ctx),
    weekendDays: moved ? weekendDaysOf({ start: next.patch.start, end: next.patch.end, recurrence: { type: "none" } }, ctx) : [],
    // 이 회차는 원래 일정에서 떨어져 새 일정이 되므로 eventId를 두지 않는다(#763).
    span: { start: next.patch.start, end: next.patch.end, isAllDay: next.patch.isAllDay === true, title: next.patch.title },
    ...(followUp ? { followUp } : {}),
  };
};

const commitOccurrence = async (ctx, event, scope, data) => {
  const plan = planOccurrence(event, data, ctx);
  if (plan.error) throw new AlterError("INVALID_INPUT", 400, plan.summary);
  const { next } = plan;
  // 화면의 '이 날짜만' 수정과 같은 컨트롤러 길(applyTo "this")로 저장한다.
  const { update } = await import("../../../controllers/calendarEvents.js");
  const { patch } = next;
  await callController(update, {
    user: controllerUser(ctx),
    params: { _id: String(event._id) },
    label: "일정 수정",
    forbidden: "학교 일정은 학교 관리자만 고칠 수 있습니다.",
    body: {
      applyTo: "this",
      occurrence: data.occurrence,
      title: patch.title,
      description: patch.description,
      start: patch.start.toISOString(),
      end: patch.end.toISOString(),
      isAllDay: patch.isAllDay,
    },
  });
  return {
    summary: `${SCOPE_WORD[scope]} 반복 일정 「${event.title}」의 ${next.before} 회차를 ${next.after}${particle(next.after, "으로/로")} 바꿨습니다. 원래 회차는 반복에서 빠졌고, 다른 회차는 그대로입니다.`,
  };
};

export default defineTool({
  name: "update_my_calendar_event", mcp: "off",
  label: "일정 수정",
  description:
    "내 일정(학교 관리자는 학교 일정도) 하나를 고칩니다. 여러 날 일정의 종료일은 endDate. 반복 일정은 반복 전체를, occurrence(회차 날짜)를 주면 그 회차만 고칩니다.",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  findsWith: ["get_my_calendar"], // 대상 일정 id(#2424)
  refresh: "calendar",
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
    "일정 수정·삭제는 id를 모르면 get_my_calendar로 찾고 update_my_calendar_event(바꿀 값만) 또는 delete_my_calendar_event.",
  ],
  include: (deps) => wantsBoardWork(deps, "schedule"),
  async propose(ctx, input) {
    const found = await findWritableEvent(ctx, input.id);
    if (!found) return { error: "NOT_FOUND", summary: (await notWritableReason(ctx, input.id)) || NOT_EDITABLE };
    const { event, scope } = found;
    if (input.occurrence) return proposeOccurrence(ctx, event, scope, input);
    const filled = await fillRepeatEnd(ctx, event, input);
    const data = filled.data;
    const next = planEventUpdate(event, data, ctx);
    if (next.error) return next;
    const summary = describe(event, next, scope);
    if (!summary) return { error: "INVALID_INPUT", summary: NOTHING_CHANGES };
    // 시간을 옮길 때만 새 시간에 걸린 일을 카드에 적는다(옮기는 그 일정은 뺀다).
    const clash =
      next.after !== next.before
        ? await clashNote(ctx, { start: next.patch.start, end: next.patch.end, isAllDay: next.patch.isAllDay, excludeId: event._id, title: next.patch.title || event.title })
        : "";
    const followUp = [next.after !== next.before ? notifyFollowUp(event.title, "move") : "", filled.note].filter(Boolean).join(" ");
    // 주말 확인은 바뀐 뒤의 회차로 한다(카드 글에 함께 적힌 바꾸기 전 날짜는 보지 않는다). 시간을 옮기지 않으면 볼 날이 없다.
    const weekendDays =
      next.after !== next.before
        ? weekendDaysOf({
            start: next.patch.start || event.start,
            end: next.patch.end || event.end,
            recurrence: next.patch.recurrence || event.recurrence,
          }, ctx)
        : [];
    // 카드의 표(#706): 바뀌는 항목은 바꾸기 전과 뒤를 함께 보인다. 안 바뀌는 항목은 어떤 일정인지 알아보게 둔다.
    const oldMemo = String(event.description || "").trim();
    const newMemo = String(next.patch.description || "").trim();
    const changed = (before, after) => (before === after ? { value: after } : { value: after || "(비움)", before: before || "(없음)" });
    const card = {
      fields: [
        sayField("구분", say(scope === "school" ? "say.value.schoolEvent" : "say.value.personalEvent")),
        saidField({ label: "일정명", ...changed(event.title, next.patch.title) }),
        saidField({ label: "일시", ...changed(next.before, next.after) }),
        ...(oldMemo || newMemo ? [saidField({ label: "메모", ...changed(oldMemo, newMemo) })] : []),
        ...(next.alertAfter !== undefined ? [saidField({ label: "알림", ...changed(next.alertBefore, next.alertAfter) })] : []),
      ],
      note: sayJoin([isRecurring(event) ? say("say.note.seriesChanges").text : "", clash]).trim(),
    };
    // 바꾼 뒤 이 일정이 차지할 시간. 함께 담은 카드에서 항목끼리 겹치는지 본다(#763).
    const span = {
      start: next.patch.start || event.start,
      end: next.patch.end || event.end,
      isAllDay: (next.patch.isAllDay ?? event.isAllDay) === true,
      title: next.patch.title || event.title,
      eventId: String(event._id || ""),
    };
    return {
      summary: `${summary}${clash}`,
      card,
      weekendDays,
      span,
      pin: eventPin(event, ctx),
      // 같은 일정을 한 턴에 다시 고치면 카드의 앞 항목을 바꾼다(writeConfirm, #788).
      target: String(event._id),
      ...(data !== input ? { input: data } : {}),
      ...(followUp ? { followUp } : {}),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const found = await findWritableEvent(ctx, data.id);
    if (!found) throw new AlterError("NOT_FOUND", 404, "일정을 찾을 수 없거나 고칠 수 없는 일정입니다.");
    const { event, scope } = found;
    if (pin && pin !== eventPin(event, ctx)) throw new AlterError("INVALID_INPUT", 409, CHANGED_SINCE_CARD);
    if (data.occurrence) return commitOccurrence(ctx, event, scope, data);
    const next = planEventUpdate(event, data, ctx);
    if (next.error) throw new AlterError("INVALID_INPUT", 400, next.summary);
    // 캘린더 화면의 일정 수정과 같은 컨트롤러로 저장한다(권한·알림 대기열이 같다). 학교 알림은 끈다.
    const { update } = await import("../../../controllers/calendarEvents.js");
    const { patch } = next;
    await callController(update, {
      user: controllerUser(ctx),
      params: { _id: String(event._id) },
      label: "일정 수정",
      forbidden: "학교 일정은 학교 관리자만 고칠 수 있습니다.",
      body: {
        title: patch.title,
        description: patch.description,
        start: patch.start.toISOString(),
        end: patch.end.toISOString(),
        isAllDay: patch.isAllDay,
        ...(patch.recurrence ? { recurrence: patch.recurrence } : {}),
        ...(patch.reminder ? { reminder: patch.reminder } : {}),
        ...(patch.scheduleStart ? { scheduleStart: patch.scheduleStart } : {}),
        notifySchool: false,
      },
    });
    return {
      summary: `${SCOPE_WORD[scope]} 일정을 「${patch.title}」 (${next.after})${particle(next.after, "으로/로")} 바꿨습니다.`,
      // 저장 뒤 다시 읽기(#879)가 견줄 값. 고친 뒤 일정의 제목과 시작 시각.
      expect: { id: String(event._id), title: patch.title, start: patch.start.toISOString() },
    };
  },
  // 저장 뒤 다시 읽기(#879). 한 회차만 고친 반복 일정은 원본이 그대로라 보지 않는다.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.id) return null;
    const event = await readCalendarEvent(ctx.academyId, expect.id);
    if (!event) return { ok: false, note: "고친 일정이 캘린더에 없습니다." };
    if (event.title !== expect.title) return { ok: false, note: "저장된 일정 제목이 요청과 다릅니다." };
    if (!sameInstant(event.start, expect.start)) return { ok: false, note: "저장된 일정 시각이 요청과 다릅니다." };
    return { ok: true };
  },
});
