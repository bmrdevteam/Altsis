/**
 * 확인 카드 저장소. 스킬 디스패치와 쓰기 도구가 같은 카드를 쓴다.
 * 부팅 경로가 Mongo 저장소를 등록하고, 등록 전에는 메모리에 둔다. 도메인을 import하지 않는다.
 */

import { issueConfirmation, publicConfirmation } from "../core/confirmation.js";
import { recordSkillAudit, resetAuditPort } from "./auditPort.js";
import { closeTask, resetTaskStore, syncTask } from "./taskStore.js";

const memory = new Map();
let port = null;

const memoryKey = (academyId, id) => `${academyId || "local"}:${id}`;

export const registerConfirmationPort = (next) => {
  port = next && typeof next.save === "function" && typeof next.get === "function" ? next : null;
};

export const resetConfirmationStore = () => {
  memory.clear();
  port = null;
  resetAuditPort();
  resetTaskStore();
};

const saveRecord = async (academyId, record) => {
  if (port) return port.save(academyId, record);
  memory.set(memoryKey(academyId, record.id), record);
  return record;
};

export const loadRecord = async (academyId, id) => {
  if (port) return port.get(academyId, id);
  return memory.get(memoryKey(academyId, id)) || null;
};

/**
 * 카드를 쓴 것으로 바꾼다. 아직 쓰이지 않은 카드일 때만 바뀌고, 바꾼 요청만 true 를 받는다.
 * 읽은 뒤 저장하기까지 사이에 같은 카드로 다른 요청이 들어와도 실행은 한 번이다.
 * spend 가 없는 저장소는 예전처럼 덮어쓴다.
 */
export const spendRecord = async (academyId, next) => {
  const spent = await spendOnce(academyId, next);
  // 계획을 건 카드를 누르거나 취소하면 작업의 첫 단계 상태도 바뀐다(#877: 「0/1 완료」).
  if (spent && next?.payload?.plan) await syncTask(academyId, next, next.payload.plan);
  return spent;
};

const spendOnce = async (academyId, next) => {
  if (port) {
    if (typeof port.spend === "function") return port.spend(academyId, next);
    await port.save(academyId, next);
    return true;
  }
  const key = memoryKey(academyId, next.id);
  const current = memory.get(key);
  if (!current || current.consumed) return false;
  memory.set(key, next);
  return true;
};

/**
 * 카드에 남은 단계 계획(core/stepPlan.js)을 붙이거나 갱신한다. 계획 칸만 바꾸고 쓴 표시·상태는 건드리지 않는다.
 * 카드 전체를 다시 저장하면, 읽은 뒤 저장하기 사이에 카드가 쓰였을 때 쓴 표시를 되돌릴 수 있다.
 */
export const setPlan = async (academyId, id, plan) => {
  const before = (await loadRecord(academyId, id))?.payload?.plan?.id;
  const changed = await writePlan(academyId, id, plan);
  if (!changed) return changed;
  // 카드에 다른 계획을 다시 걸면 예전 계획의 사본을 닫는다(#1306: 한 요청에 작업 두 줄).
  if (before && plan?.id && String(before) !== String(plan.id)) await closeTask(academyId, before, "replaced");
  await syncTask(academyId, await loadRecord(academyId, id), plan);
  return changed;
};

const writePlan = async (academyId, id, plan) => {
  if (port) {
    if (typeof port.setPlan === "function") return port.setPlan(academyId, id, plan);
    const record = await port.get(academyId, id);
    if (!record) return false;
    await port.save(academyId, { ...record, payload: { ...(record.payload || {}), plan } });
    return true;
  }
  const record = memory.get(memoryKey(academyId, id));
  if (!record) return false;
  record.payload = { ...(record.payload || {}), plan };
  return true;
};

/**
 * 저장 뒤 확인되지 않은 쓰기(#879)를 카드에 남긴다. "다시 확인"이 같은 확인을 다시 돌린다.
 * 다시 확인 칸만 바꾸고 쓴 표시·상태는 건드리지 않는다. 빈 목록이면 지운다.
 */
export const setRecheck = async (academyId, id, recheck) => {
  const next = Array.isArray(recheck) && recheck.length ? recheck : null;
  if (port) {
    if (typeof port.setRecheck === "function") return port.setRecheck(academyId, id, next);
    return false;
  }
  const record = memory.get(memoryKey(academyId, id));
  if (!record) return false;
  record.payload = { ...(record.payload || {}), recheck: next };
  return true;
};

/**
 * 계획을 읽은 뒤 바뀌지 않았을 때만 바꾼다(이어하기 맡기, core/stepResume.js). 바꿨으면 true.
 * expected: { planId, resumes }. 같은 계획을 두 요청이 동시에 이어 해도 하나만 통과한다.
 */
export const swapPlan = async (academyId, id, expected, plan) => {
  const changed = await exchangePlan(academyId, id, expected, plan);
  if (changed) await syncTask(academyId, await loadRecord(academyId, id), plan);
  return changed;
};

const exchangePlan = async (academyId, id, expected, plan) => {
  if (port) {
    if (typeof port.swapPlan === "function") return port.swapPlan(academyId, id, expected, plan);
    return false;
  }
  const record = memory.get(memoryKey(academyId, id));
  const current = record?.payload?.plan;
  if (!current || current.id !== expected?.planId || (Number(current.resumes) || 0) !== expected?.resumes) return false;
  record.payload = { ...record.payload, plan };
  return true;
};

export const actorIdOf = (ctx) => String(ctx?.user?._id || ctx?.user?.id || "");
const schoolIdOf = (ctx) => String(ctx?.school?._id || ctx?.schoolId || "");

export const noteDispatch = async (entry) => {
  await recordSkillAudit(entry);
};

export const issueCard = async ({ academyId, ctx, skillId, stage, request, summary, title, payload, summaryLimit, details, i18n }) => {
  const record = issueConfirmation({
    skillId,
    stage,
    actorId: actorIdOf(ctx),
    schoolId: schoolIdOf(ctx),
    request,
    conversationId: ctx?.conversationId || "",
  });
  record.payload = payload || null;
  await saveRecord(academyId, record);
  // 계획을 건 카드면 "진행 중 작업" 사본을 만든다(#877).
  if (record.payload?.plan) await syncTask(academyId, record, record.payload.plan);
  return publicConfirmation(record, { title, summary, details, ...(i18n ? { i18n } : {}), ...(summaryLimit ? { summaryLimit } : {}) });
};
