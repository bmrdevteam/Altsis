/**
 * 일정 하나를 지운다. 확인 카드를 누른 뒤에만 지운다. 본인이 직접 만든 개인 일정과,
 * 학교 관리자라면 이 학교의 학교 일정(policy/calendarAccess.js). 반복 일정은 반복 전체가 지워진다(카드에 적는다).
 * occurrence(회차 날짜)를 주면 그 회차만 반복에서 뺀다(#762).
 * 캘린더 화면의 삭제와 같은 컨트롤러로 지운다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { CHANGED_SINCE_CARD, eventLabel, eventLabelWithRepeat, eventPin, isRecurring } from "../lib/personalEventPlan.js";
import { controllerUser, findWritableEvent, notWritableReason } from "../lib/eventAccess.js";
import { occurrenceOn } from "../../../utils/calendarRecurrence.js";
import { DATE_RE, zoneFrom } from "../lib/wallTime.js";
import { callController } from "../lib/controllerCall.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { EVENT_ID_RE, NOT_EDITABLE, SCOPE_WORD } from "./updateMyCalendarEvent.tool.js";
import { notifyFollowUp } from "../lib/sharedAppointment.js";
import { readCalendarEvent } from "../lib/savedRead.js";
import { saidField, say, sayDone, sayField } from "../../core/say.js";

const input = z
  .object({
    id: z.string().regex(EVENT_ID_RE, "일정 id가 올바르지 않습니다."),
    occurrence: z.string().regex(DATE_RE, "회차 날짜는 YYYY-MM-DD 형식입니다.").optional(),
  })
  .strict();

/** 한 회차만 지울 때 그 회차. 반복이 아니거나 그날 회차가 없으면 { error, summary }. */
const pickOccurrence = (event, occurrence, at) => {
  if (!isRecurring(event)) return { error: "INVALID_INPUT", summary: "반복 일정이 아니어서 occurrence를 쓸 수 없습니다. occurrence 없이 지우세요." };
  const span = occurrenceOn(event, occurrence, { zone: zoneFrom(at) });
  if (!span) return { error: "INVALID_INPUT", summary: "그 날짜에는 이 반복 일정의 회차가 없습니다. get_my_calendar로 회차 날짜를 확인하세요." };
  return { span, label: eventLabel({ start: span.start, end: span.end, isAllDay: event.isAllDay }, at) };
};

const target = (event, scope, at) =>
  `${SCOPE_WORD[scope]} ${isRecurring(event) ? "반복 일정 전체 " : "일정 "}「${event.title}」 (${eventLabelWithRepeat(event, at)})`;

export default defineTool({
  name: "delete_my_calendar_event", mcp: "off",
  label: "일정 삭제",
  description:
    "내 일정(학교 관리자는 학교 일정도) 하나를 지웁니다. 반복 일정은 반복 전체를, occurrence(회차 날짜)를 주면 그 회차만 지웁니다.",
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
  promptHints: ["이름이 같은 일정이 여럿이면 어느 것인지 먼저 물으세요."],
  include: (deps) => wantsBoardWork(deps, "schedule"),
  async propose(ctx, data) {
    const found = await findWritableEvent(ctx, data.id);
    if (!found) return { error: "NOT_FOUND", summary: (await notWritableReason(ctx, data.id)) || NOT_EDITABLE };
    if (data.occurrence) {
      const { event, scope } = found;
      const picked = pickOccurrence(event, data.occurrence, ctx);
      if (picked.error) return picked;
      const keep = say("say.note.occurrenceRemoved").text;
      const card = {
        danger: true,
        fields: [
          sayField("구분", say(scope === "school" ? "say.value.schoolEventOnce" : "say.value.personalEventOnce")),
          { label: "일정명", value: event.title },
          saidField({ label: "지울 회차", value: picked.label }),
          saidField({ label: "반복", value: eventLabelWithRepeat(event, ctx) }),
        ],
        note: keep,
      };
      const followUp = notifyFollowUp(event.title, "cancel");
      return {
        summary: `${SCOPE_WORD[scope]} 반복 일정 「${event.title}」의 ${picked.label} 회차만 지웁니다. ${keep}`,
        card,
        pin: eventPin(event, ctx),
        ...(followUp ? { followUp } : {}),
      };
    }
    const what = target(found.event, found.scope, ctx);
    const followUp = notifyFollowUp(found.event.title, "cancel");
    const { event, scope } = found;
    const memo = String(event.description || "").trim();
    // 카드의 표(#706). 지우기는 되돌릴 수 없어 위험 표시를 단다.
    const card = {
      danger: true,
      fields: [
        sayField("구분", say(scope === "school" ? "say.value.schoolEvent" : "say.value.personalEvent")),
        { label: "일정명", value: event.title },
        saidField({ label: "일시", value: eventLabelWithRepeat(event, ctx) }),
        ...(memo ? [{ label: "메모", value: memo }] : []),
      ],
      note: say(isRecurring(event) ? "say.note.seriesDeleted" : "say.note.eventDeleted").text,
    };
    return { summary: `${what}${particle(what, "을/를")} 지웁니다.`, card, pin: eventPin(event, ctx), ...(followUp ? { followUp } : {}) };
  },
  async commit(ctx, data, { pin } = {}) {
    const found = await findWritableEvent(ctx, data.id);
    if (!found) throw new AlterError("NOT_FOUND", 404, "일정을 찾을 수 없거나 지울 수 없는 일정입니다.");
    if (pin && pin !== eventPin(found.event, ctx)) throw new AlterError("INVALID_INPUT", 409, CHANGED_SINCE_CARD);
    const { remove } = await import("../../../controllers/calendarEvents.js");
    if (data.occurrence) {
      const picked = pickOccurrence(found.event, data.occurrence, ctx);
      if (picked.error) throw new AlterError("INVALID_INPUT", 400, picked.summary);
      await callController(remove, {
        user: controllerUser(ctx),
        params: { _id: String(found.event._id) },
        query: { occurrence: data.occurrence },
        label: "일정 삭제",
        forbidden: "학교 일정은 학교 관리자만 지울 수 있습니다.",
      });
      return { summary: sayDone(`${SCOPE_WORD[found.scope]} 반복 일정 「${found.event.title}」의 ${picked.label} 회차를 지웠습니다. 다른 회차는 그대로입니다.`, "say.done.eventOccurrenceDeleted", { title: found.event.title }, true) };
    }
    const what = target(found.event, found.scope, ctx);
    await callController(remove, {
      user: controllerUser(ctx),
      params: { _id: String(found.event._id) },
      label: "일정 삭제",
      forbidden: "학교 일정은 학교 관리자만 지울 수 있습니다.",
    });
    return { summary: sayDone(`${what}${particle(what, "을/를")} 지웠습니다.`, isRecurring(found.event) ? "say.done.eventSeriesDeleted" : "say.done.eventDeleted", { title: found.event.title }, true) };
  },
  // 저장 뒤 다시 읽기(#879): 지운 일정이 더는 없는지. 한 회차만 지운 반복 일정은 원본이 남으니 보지 않는다.
  async verify(ctx, data) {
    if (data.occurrence) return null;
    const event = await readCalendarEvent(ctx.academyId, data.id);
    return event ? { ok: false, note: "지운 일정이 아직 캘린더에 있습니다." } : { ok: true };
  },
});
