/** 대화에 저장하는 예약 제안의 모양(alterConversations.js가 메시지를 저장할 때 쓴다). */

const clip = (value, max) => (typeof value === "string" ? value.slice(0, max) : undefined);

/**
 * 모델이 낸 예약 제안을 저장할 모양으로. 알려진 필드만 남기고 길이를 자른다.
 * 저장할 때 이 값을 다시 검증하므로(confirmProposal) 여기서는 모양만 맞춘다.
 */
export const normalizeScheduleProposal = (value) => {
  if (!value || typeof value !== "object" || value.saved === true) return null;
  const id = typeof value.id === "string" && /^[a-f0-9]{32}$/.test(value.id) ? value.id : "";
  if (!id || !["create", "delete"].includes(value.action)) return null;
  const out = { id, status: "pending", action: value.action };
  if (value.action === "delete") {
    out.scheduleId = clip(value.scheduleId, 40) || "";
    // 카드가 어느 예약인지 보여 주는 제목. 예전 대화의 제안에는 없다.
    const title = clip(value.title, 200);
    if (title) out.title = title;
    return out;
  }
  out.title = clip(value.title, 200) || "";
  out.prompt = clip(value.prompt, 4000) || "";
  out.timezone = clip(value.timezone, 64) || "";
  out.trigger = value.trigger === "event" ? "event" : "time";
  // 낱말 판정이 막은 예약 내용을 판단기가 조회로 확인한 제안(tools/defs/manageSchedule.tool.js). 저장할 때 낱말 판정을 다시 하지 않는다(#2749).
  if (value.readOnlyJudged === true) out.readOnlyJudged = true;
  if (value.schedule && typeof value.schedule === "object") {
    out.schedule = {
      kind: clip(value.schedule.kind, 20),
      time: clip(value.schedule.time, 10),
      weekdays: Array.isArray(value.schedule.weekdays)
        ? value.schedule.weekdays.filter((d) => Number.isInteger(d)).slice(0, 7)
        : undefined,
      onceAt: clip(value.schedule.onceAt, 40),
    };
  }
  if (value.event && typeof value.event === "object") {
    out.event = {
      types: Array.isArray(value.event.types)
        ? value.event.types.filter((t) => typeof t === "string").map((t) => t.slice(0, 60)).slice(0, 20)
        : [],
      debounceMs: Number.isFinite(Number(value.event.debounceMs)) ? Number(value.event.debounceMs) : undefined,
      dmOptIn: value.event.dmOptIn === true,
    };
  }
  return JSON.parse(JSON.stringify(out));
};
