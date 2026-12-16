/**
 * 확인 카드를 누른 뒤 그 카드에 걸린 남은 단계 계획(#866, core/stepPlan.js)을 정리한다.
 * 취소하면 남은 단계를 모두 버리고, 저장이 실패하면 뒤 단계도 하지 않는다. 시간이 지났으면 건너뛴다.
 * 저장에 성공하면 저장한 대상을 계획에 남겨 다음 단계가 그 id를 대상으로 쓴다(core/stepResume.js).
 * 계획은 처음 카드에만 있고, 이어 한 턴이 낸 카드는 planRef로 그 계획을 가리킨다.
 * 이어 하기는 계획이 있는 카드 id로 서버가 연다(사용자가 보낸 문장으로 이어 가지 않음).
 */

import { closePlan, planExpired, planStatusLines, publicSteps } from "../../core/stepPlan.js";
import { recordCard } from "../../core/stepResume.js";
import { loadRecord, setPlan } from "../../skills/confirmationStore.js";

/** 이 카드가 건 계획과 그 계획이 있는 카드. 다른 사람의 카드를 가리키면 없는 것으로 본다. */
const planHome = async (academyId, record) => {
  if (record?.payload?.plan) return { home: record, n: null };
  const ref = record?.payload?.planRef;
  if (!ref?.cardId || !Number.isInteger(ref.n)) return null;
  const home = await loadRecord(academyId, String(ref.cardId));
  if (!home?.payload?.plan || String(home.actorId) !== String(record.actorId)) return null;
  return { home, n: ref.n };
};

/** @returns {Promise<{ plan: object, cardId: string }|null>} 정리한 계획. 걸린 계획이 없으면 null. */
export const settlePlan = async ({ academyId, record, action, done, now = Date.now() }) => {
  const found = await planHome(academyId, record);
  const plan = found?.home?.payload?.plan;
  if (!plan || !Array.isArray(plan.steps)) return null;
  let next = plan;
  if (action === "cancel") next = closePlan(plan, "cancelled");
  else if (!done?.ok) next = closePlan(recordCard(plan, { n: found.n, ok: false, note: done?.message }), "previous_failed");
  else if (planExpired(plan, now)) next = closePlan(plan, "expired");
  else next = recordCard(plan, { n: found.n, ok: true, saved: done.saved, shown: done.shown || [] });
  if (next !== plan) await setPlan(academyId, found.home.id, next);
  return { plan: next, cardId: found.home.id };
};

/** 화면에 보일 계획. 모델이 적은 quote와 도구 이름, 저장 대상 id는 싣지 않는다. cardId로 이어 하기를 연다. */
export const publicPlan = (settled) => {
  const plan = settled?.plan;
  return plan
    ? {
        id: plan.id,
        cardId: settled.cardId,
        state: plan.state,
        steps: publicSteps(plan),
        lines: planStatusLines(plan),
      }
    : null;
};

/**
 * 감사 기록의 작업·단계(#879). 작업은 카드에 걸린 남은 단계 계획, 단계는 그 안의 번호다.
 * 계획을 처음 건 카드는 계획의 단계보다 앞선 쓰기라 0이다. check는 저장 뒤 다시 읽은 결과다.
 */
export const auditStep = (record, settled, check = "") => {
  const result = check ? { check } : {};
  if (!settled?.plan?.id) return result;
  const n = record?.payload?.planRef?.n;
  return { ...result, taskId: String(settled.plan.id), stepId: String(Number.isInteger(n) ? n : 0) };
};

/**
 * 이 턴이 낸 카드에 걸린 남은 단계(#866). 카드를 누르기 전에 "카드 뒤에 무엇이 이어지는가"를 보여 준다.
 * 측정(카드 뒤 남은 단계 문제군)과 화면이 같은 값을 본다. 모델이 적은 quote·도구 이름·대상 id는 싣지 않는다.
 * @returns {Promise<Array<{ n: number, purpose: string, status: string }>>}
 */
export const cardSteps = async (academyId, cardId) => {
  if (!cardId) return [];
  const record = await loadRecord(academyId, cardId).catch(() => null);
  return record?.payload?.plan ? publicSteps(record.payload.plan) : [];
};
