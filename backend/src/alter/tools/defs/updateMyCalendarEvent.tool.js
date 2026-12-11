/**
 * 본인이 직접 만든 개인 일정 하나를 고친다. 확인 카드를 누른 뒤에만 저장한다.
 * 반복 일정, 동기화된 수업·메모 일정, 학교 일정, 다른 사람 일정은 고치지 않는다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import {
  findEditablePersonalEvent,
  updatePersonalCalendarEvent,
} from "../../../services/personalPlannerWrites.js";
import { defineTool } from "../defineTool.js";
import { CHANGED_SINCE_CARD, eventPin, planEventUpdate } from "../lib/personalEventPlan.js";
import { DATE_RE, MEMO_MAX, memoNote, TIME_RE } from "../lib/wallTime.js";
import { clashNote } from "../lib/timeClash.js";
import { notifyFollowUp } from "../lib/sharedAppointment.js";

export const EVENT_ID_RE = /^[a-f0-9]{24}$/;
export const NOT_EDITABLE = "본인이 직접 만든 개인 일정만 고치거나 지울 수 있습니다. get_my_calendar의 id를 쓰세요.";

const input = z
  .object({
    id: z.string().regex(EVENT_ID_RE, "일정 id가 올바르지 않습니다."),
    title: z.string().trim().min(1, "일정 제목이 비었습니다.").max(100, "일정 제목은 100자까지입니다.").optional(),
    date: z.string().regex(DATE_RE, "날짜는 YYYY-MM-DD 형식입니다.").optional(),
    startTime: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다.").optional(),
    endTime: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다.").optional(),
    allDay: z.boolean().optional(),
    memo: z.string().max(MEMO_MAX, `메모는 ${MEMO_MAX}자까지입니다.`).optional(),
  })
  .strict();

export const NOTHING_CHANGES = "지금 일정과 같아 바꿀 내용이 없습니다.";

/**
 * 카드 문구. 바뀌는 것만 적는다: 제목만 바꾸는데 일시까지 "바꾼다"고 적으면 무엇이 달라지는지 헷갈린다.
 * 바뀌는 것이 없으면 null.
 */
const describe = (event, next) => {
  const changes = [];
  if (next.patch.title !== event.title) {
    changes.push(`제목을 「${next.patch.title}」${particle(next.patch.title, "으로/로")}`);
  }
  if (next.after !== next.before) changes.push(`일시를 ${next.after}${particle(next.after, "으로/로")}`);
  const memoChanged = next.patch.description !== String(event.description || "");
  if (!changes.length && !memoChanged) return null;
  // 메모는 저장될 내용을 전부 보인다(지우는 것이면 지운다고 적는다).
  const memo = memoChanged
    ? next.patch.description.trim()
      ? memoNote(next.patch.description)
      : " 메모는 지웁니다."
    : "";
  const what = changes.length ? `의 ${changes.join(", ")} 바꿉니다.` : "의 메모를 바꿉니다.";
  return `개인 일정 「${event.title}」 (${next.before})${what}${memo}`;
};

export default defineTool({
  name: "update_my_calendar_event",
  label: "개인 일정 수정",
  description:
    "본인이 만든 개인 일정 하나를 고칩니다. 확인 카드를 만들고, 누르면 저장합니다.",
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
    "개인 일정 수정·삭제는 id를 모르면 get_my_calendar로 찾고 update_my_calendar_event(바꿀 값만) 또는 delete_my_calendar_event.",
  ],
  include: () => true,
  async propose(ctx, data) {
    const event = await findEditablePersonalEvent(ctx.academyId, ctx.user, data.id);
    if (!event) return { error: "NOT_FOUND", summary: NOT_EDITABLE };
    const next = planEventUpdate(event, data);
    if (next.error) return next;
    const summary = describe(event, next);
    if (!summary) return { error: "INVALID_INPUT", summary: NOTHING_CHANGES };
    // 시간을 옮길 때만 새 시간에 걸린 일을 카드에 적는다(옮기는 그 일정은 뺀다).
    const clash =
      next.after !== next.before
        ? await clashNote(ctx, { start: next.patch.start, end: next.patch.end, isAllDay: next.patch.isAllDay, excludeId: event._id, title: next.patch.title || event.title })
        : "";
    const followUp = next.after !== next.before ? notifyFollowUp(event.title, "move") : "";
    return { summary: `${summary}${clash}`, pin: eventPin(event), ...(followUp ? { followUp } : {}) };
  },
  async commit(ctx, data, { pin } = {}) {
    const event = await findEditablePersonalEvent(ctx.academyId, ctx.user, data.id);
    if (!event) throw new AlterError("NOT_FOUND", 404, "일정을 찾을 수 없거나 고칠 수 없는 일정입니다.");
    if (pin && pin !== eventPin(event)) throw new AlterError("INVALID_INPUT", 409, CHANGED_SINCE_CARD);
    const next = planEventUpdate(event, data);
    if (next.error) throw new AlterError("INVALID_INPUT", 400, next.summary);
    const saved = await updatePersonalCalendarEvent({
      academyId: ctx.academyId,
      user: ctx.user,
      eventId: data.id,
      patch: next.patch,
    });
    if (!saved) throw new AlterError("NOT_FOUND", 404, "일정을 찾을 수 없거나 고칠 수 없는 일정입니다.");
    return { summary: `개인 일정을 「${next.patch.title}」 (${next.after})${particle(next.after, "으로/로")} 바꿨습니다.` };
  },
});
