/**
 * Mongo port for dispatch confirmations. The skill layer calls this only
 * after boot registers it.
 */

import { AlterConfirmation } from "../models/AlterConfirmation.js";
import { User } from "../models/User.js";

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
      { $set: { consumed: true, status: record.status, ...(record.closedBy ? { closedBy: record.closedBy } : {}) } }
    );
    return result.modifiedCount === 1;
  },
};

/** 이 대화에서 이 스킬로 마지막에 낸 카드. 버린 카드도 본다(「더 밝게」처럼 고쳐 달라는 말의 바탕). */
export const lastConfirmationOf = async ({ academyId, userId, conversationId, skillId }) => {
  if (!userId || !conversationId) return null;
  const doc = await AlterConfirmation(academyId).findOne({ user: userId, conversationId, skillId }).sort({ createdAt: -1 }).lean();
  return toRecord(doc);
};

/** 확인 카드 상태(#1098). 쓰이지 않았고 기한이 지나지 않았으면 대기. */
export const confirmationState = (doc, now = new Date()) => {
  if (doc?.status === "cancelled") return doc.closedBy === "revised" ? "revised" : "cancelled";
  if (doc?.consumed === true || doc?.status === "consumed") return "consumed";
  if (doc?.expiresAt && new Date(doc.expiresAt).getTime() <= now.getTime()) return "expired";
  return "pending";
};

/**
 * 학원 관리자가 Alter로 보는 확인 요청 기록(#1098). 기간 안에 만든 카드와, 지금 대기 중인 카드 수.
 * 사용자에게 보이지 않고 버린 카드(답을 두 번 만들어 고를 때, 한 턴에서 합칠 때)는 싣지 않는다: 누른 적 없는 「취소」로 셌다.
 * 요청 원문(request)과 저장할 값(payload)은 싣지 않는다. 화면 감사 로그처럼 이름·시각·작업·상태만.
 */
export const viewAlterConfirmations = async ({ academyId, from, to, now = new Date(), limit = 40 }) => {
  const model = AlterConfirmation(academyId);
  const fields = "user skillId stage status closedBy consumed expiresAt createdAt";
  const openFilter = { consumed: { $ne: true }, status: { $nin: ["consumed", "cancelled"] }, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] };
  const [docs, open, pendingTotal] = await Promise.all([
    model.find({ createdAt: { $gte: from, $lte: to }, closedBy: { $ne: "dropped" } }).select(fields).sort({ createdAt: -1 }).limit(500).lean(),
    model.find(openFilter).select(fields).sort({ createdAt: -1 }).limit(limit).lean(),
    model.countDocuments(openFilter),
  ]);
  const ids = [...new Set([...docs, ...open].map((doc) => String(doc.user || "")).filter(Boolean))];
  const users = ids.length ? await User(academyId).find({ _id: { $in: ids } }).select("userName").lean() : [];
  const names = new Map(users.map((row) => [String(row._id), row.userName]));
  const shape = (doc) => ({
    createdAt: doc.createdAt,
    userName: names.get(String(doc.user || "")) || "",
    skillId: doc.skillId || "",
    stage: doc.stage || "",
    state: confirmationState(doc, now),
  });
  return { records: docs.slice(0, limit).map(shape), total: docs.length, all: docs.map(shape), pending: open.map(shape), pendingTotal };
};

/** 누른 카드의 일이 이 시간 안이면 아직 하는 중으로 본다. 그림(모델마다 120초)과 초안이 끝나고도 남는다. */
export const CARD_RUN_MS = 6 * 60 * 1000;

/**
 * 대화 기록의 카드가 아직 「대기」인데 실제 카드는 이미 쓰였으면 「쓰임」으로 보인다. 카드 결과는 일이 끝나야
 * 메시지에 적혀, 그 사이 새로고침하면 누를 수 있는 카드가 되살아나 다시 누르게 됐다(#1159 35R).
 * 쓰였지만 결과가 메시지에 없는 카드에는 unfinished를 붙인다: running(하는 중), unknown(끝내 결과가 적히지 않음).
 * 이 구분이 없어 화면이 그리는 중인 그림 카드를 끝난 것으로 읽고 「진행할까요?」만 남긴 채 멈췄다(2026-12-31).
 */
export const withSpentCards = async (academyId, rows = [], now = Date.now()) => {
  const pending = rows.filter((row) => row?.confirmation?.id && !["consumed", "cancelled"].includes(row.confirmation.status));
  if (!pending.length) return rows;
  const spent = await AlterConfirmation(academyId)
    .find({ confirmationId: { $in: pending.map((row) => String(row.confirmation.id)) }, $or: [{ consumed: true }, { status: { $in: ["consumed", "cancelled"] } }] })
    .select("confirmationId status updatedAt")
    .lean();
  const stateOf = (doc) =>
    doc.status === "cancelled"
      ? { status: "cancelled" }
      : { status: "consumed", unfinished: now - new Date(doc.updatedAt || 0).getTime() < CARD_RUN_MS ? "running" : "unknown" };
  const byId = new Map(spent.map((doc) => [String(doc.confirmationId), stateOf(doc)]));
  return rows.map((row) =>
    byId.has(String(row?.confirmation?.id)) ? { ...row, confirmation: { ...row.confirmation, ...byId.get(String(row.confirmation.id)) } } : row
  );
};
