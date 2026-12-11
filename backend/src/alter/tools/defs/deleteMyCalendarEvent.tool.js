/**
 * 본인이 직접 만든 개인 일정 하나를 지운다. 확인 카드를 누른 뒤에만 지운다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";

import {
  deletePersonalCalendarEvent,
  findEditablePersonalEvent,
} from "../../../services/personalPlannerWrites.js";
import { defineTool } from "../defineTool.js";
import { CHANGED_SINCE_CARD, eventLabel, eventPin, isRecurring } from "../lib/personalEventPlan.js";
import { EVENT_ID_RE, NOT_EDITABLE } from "./updateMyCalendarEvent.tool.js";
import { notifyFollowUp } from "../lib/sharedAppointment.js";

const input = z.object({ id: z.string().regex(EVENT_ID_RE, "일정 id가 올바르지 않습니다.") }).strict();

const target = (event) =>
  `${isRecurring(event) ? "반복 일정 전체 " : ""}「${event.title}」 (${eventLabel(event)})`;

export default defineTool({
  name: "delete_my_calendar_event",
  label: "개인 일정 삭제",
  description: "본인이 만든 개인 일정 하나를 지웁니다. 확인 카드를 만들고, 누르면 지웁니다.",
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
  promptHints: ["이름이 같은 일정이 여럿이면 어느 것인지 먼저 물으세요."],
  include: () => true,
  async propose(ctx, data) {
    const event = await findEditablePersonalEvent(ctx.academyId, ctx.user, data.id);
    if (!event) return { error: "NOT_FOUND", summary: NOT_EDITABLE };
    const followUp = notifyFollowUp(event.title, "cancel");
    return { summary: `개인 일정 ${target(event)}${particle(target(event), "을/를")} 지웁니다.`, pin: eventPin(event), ...(followUp ? { followUp } : {}) };
  },
  async commit(ctx, data, { pin } = {}) {
    if (pin) {
      const current = await findEditablePersonalEvent(ctx.academyId, ctx.user, data.id);
      if (current && pin !== eventPin(current)) throw new AlterError("INVALID_INPUT", 409, CHANGED_SINCE_CARD);
    }
    const removed = await deletePersonalCalendarEvent({ academyId: ctx.academyId, user: ctx.user, eventId: data.id });
    if (!removed) throw new AlterError("NOT_FOUND", 404, "일정을 찾을 수 없거나 지울 수 없는 일정입니다.");
    return { summary: `개인 일정 ${target(removed)}${particle(target(removed), "을/를")} 지웠습니다.` };
  },
});
