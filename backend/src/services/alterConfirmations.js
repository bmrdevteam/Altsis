/**
 * Mongo port for dispatch confirmations. The skill layer calls this only
 * after boot registers it.
 */

import { AlterConfirmation } from "../models/AlterConfirmation.js";

const toRecord = (doc) => {
  if (!doc) return null;
  return {
    id: doc.confirmationId,
    skillId: doc.skillId,
    stage: doc.stage,
    actorId: String(doc.user || ""),
    schoolId: doc.school ? String(doc.school) : "",
    request: doc.request || "",
    fingerprint: doc.fingerprint || "",
    conversationId: doc.conversationId || "",
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : "",
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : "",
    consumed: doc.consumed === true,
    status: doc.status || "pending",
    payload: doc.payload || null,
  };
};

const toDoc = (record) => ({
  confirmationId: record.id,
  user: record.actorId,
  school: record.schoolId || undefined,
  skillId: record.skillId,
  stage: record.stage,
  request: record.request,
  fingerprint: record.fingerprint,
  conversationId: record.conversationId,
  expiresAt: record.expiresAt ? new Date(record.expiresAt) : undefined,
  consumed: record.consumed === true,
  status: record.status,
  payload: record.payload || null,
});

export const confirmationMongoPort = {
  async save(academyId, record) {
    await AlterConfirmation(academyId).findOneAndUpdate(
      { confirmationId: record.id },
      { $set: toDoc(record) },
      { upsert: true }
    );
    return record;
  },
  async get(academyId, id) {
    const doc = await AlterConfirmation(academyId).findOne({ confirmationId: id }).lean();
    return toRecord(doc);
  },
  /** 남은 단계 계획만 바꾼다(skills/confirmationStore.js setPlan). */
  async setPlan(academyId, id, plan) {
    const result = await AlterConfirmation(academyId).updateOne({ confirmationId: id }, { $set: { "payload.plan": plan } });
    return result.matchedCount === 1;
  },
  /** 저장 뒤 확인되지 않은 쓰기만 바꾼다(confirmationStore setRecheck, #879). */
  async setRecheck(academyId, id, recheck) {
    const result = await AlterConfirmation(academyId).updateOne({ confirmationId: id }, { $set: { "payload.recheck": recheck } });
    return result.matchedCount === 1;
  },
  /** 계획을 읽은 뒤 바뀌지 않았을 때만 바꾼다(confirmationStore swapPlan). 조건과 바꾸기가 한 번의 갱신이다. */
  async swapPlan(academyId, id, expected, plan) {
    const result = await AlterConfirmation(academyId).updateOne(
      { confirmationId: id, "payload.plan.id": expected?.planId, "payload.plan.resumes": expected?.resumes },
      { $set: { "payload.plan": plan } }
    );
    return result.modifiedCount === 1;
  },
  /**
   * 아직 쓰이지 않은 카드만 쓴 것으로 바꾼다. 바꿨으면 true.
   * 조건과 바꾸기가 한 번의 갱신이라, 겹쳐 들어온 요청 가운데 하나만 통과한다.
   */
  async spend(academyId, record) {
    const result = await AlterConfirmation(academyId).updateOne(
      {
        confirmationId: record.id,
        consumed: { $ne: true },
        status: { $nin: ["consumed", "cancelled"] },
      },
      { $set: { consumed: true, status: record.status } }
    );
    return result.modifiedCount === 1;
  },
};
