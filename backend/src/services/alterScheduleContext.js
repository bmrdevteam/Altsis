/**
 * 예약 실행 직전에 주인·권한·학원 스위치를 다시 확인한다. 거절은 모두 skip으로 표시해
 * 실행 기록에 「건너뜀」으로 남기고 모델을 부르지 않는다.
 */
import { resolveAlterContext } from "../alter/policy/access.js";
import { findActiveAccount } from "./accountAccess.js";
import { loadVisibleTriggerEvents } from "./alterEventAccess.js";

export const loadScheduleRunContext = async (academyId, doc, deps = {}) => {
  const findUser = deps.findUser || ((id) => findActiveAccount(academyId, id));
  const resolveAccess = deps.resolveAccess || resolveAlterContext;
  const loadEvents = deps.loadEvents || loadVisibleTriggerEvents;
  const user = await findUser(doc.user);
  if (!user) {
    const err = new Error("사용자를 찾을 수 없어 건너뛰었습니다.");
    err.code = "SCHEDULE_USER_MISSING";
    err.skip = true;
    throw err;
  }
  try {
    const access = await resolveAccess(academyId, user, String(doc.season), {
      runner: "agent",
    });
    // 학원 스위치를 끄면 이미 만든 예약도 모델을 부르지 않고 건너뛴다.
    if (access.academy?.alterSchedulesEnabled !== true) {
      const off = new Error("예약 실행이 꺼져 있어 건너뛰었습니다.");
      off.code = "SCHEDULES_DISABLED";
      throw off;
    }
    // 이벤트 예약 스위치를 끄면 이미 쌓인 이벤트도 읽지 않는다.
    if (doc.trigger === "event" && access.academy?.alterEventTriggersEnabled !== true) {
      const off = new Error("이벤트 예약이 꺼져 있어 건너뛰었습니다.");
      off.code = "EVENT_TRIGGERS_DISABLED";
      throw off;
    }
    const triggerEvents =
      doc.trigger === "event" ? await loadEvents(academyId, doc) : undefined;
    return { ...access, user, triggerEvents };
  } catch (err) {
    err.skip = true;
    throw err;
  }
};
