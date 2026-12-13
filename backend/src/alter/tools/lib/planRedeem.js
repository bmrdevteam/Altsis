/**
 * 확인 카드를 누른 뒤 그 카드에 붙은 남은 단계 계획(#866, core/stepPlan.js)을 정리한다.
 * 취소하면 남은 단계를 모두 버리고, 첫 저장이 실패하면 뒤 단계도 하지 않는다. 시간이 지났으면 건너뛴다.
 * 계획이 살아 있으면 그대로 둔다. 이어 하기는 계획 id로 서버가 연다(사용자가 보낸 문장으로 이어 가지 않음).
 */

import { closePlan, planExpired, planStatusLines } from "../../core/stepPlan.js";
import { setPlan } from "../../skills/confirmationStore.js";

/** @returns {Promise<object|null>} 정리한 계획. 카드에 계획이 없으면 null. */
export const settlePlan = async ({ academyId, record, action, done, now = Date.now() }) => {
  const plan = record?.payload?.plan;
  if (!plan || !Array.isArray(plan.steps)) return null;
  let next = plan;
  if (action === "cancel") next = closePlan(plan, "cancelled");
  else if (!done?.ok) next = closePlan(plan, "previous_failed");
  else if (planExpired(plan, now)) next = closePlan(plan, "expired");
  if (next !== plan) await setPlan(academyId, record.id, next);
  return next;
};

/** 화면에 보일 계획. 모델이 적은 quote와 도구 이름은 싣지 않는다. */
export const publicPlan = (plan) =>
  plan
    ? {
        id: plan.id,
        state: plan.state,
        steps: plan.steps.map(({ n, purpose, status, reason }) => ({ n, purpose, status, ...(reason ? { reason } : {}) })),
        lines: planStatusLines(plan),
      }
    : null;
