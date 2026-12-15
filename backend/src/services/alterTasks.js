/**
 * Alter 작업 사본(#877)의 Mongo 저장소. 부팅 경로가 등록한다(alter/skills/taskStore.js).
 * 사본을 못 남겨도 카드와 계획은 그대로라, 실패는 기록만 하고 넘긴다.
 */

import { AlterTask } from "../models/AlterTask.js";
import { logger } from "../log/logger.js";

const isId = (value) => /^[a-f0-9]{24}$/i.test(String(value || ""));

const toTask = (doc) =>
  doc
    ? {
        taskId: doc.taskId,
        cardId: doc.cardId,
        userId: String(doc.user || ""),
        schoolId: doc.school ? String(doc.school) : "",
        seasonId: doc.seasonId || "",
        conversationId: doc.conversationId || "",
        title: doc.title || "",
        state: doc.state || "open",
        planExpiresAt: doc.planExpiresAt ? new Date(doc.planExpiresAt).toISOString() : "",
        steps: Array.isArray(doc.steps) ? doc.steps : [],
        ...(doc.head ? { head: doc.head } : {}),
        updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
      }
    : null;

export const taskMongoPort = {
  async save(academyId, task) {
    if (!isId(task.userId)) return false;
    try {
      await AlterTask(academyId).updateOne(
        { taskId: task.taskId },
        {
          $set: {
            cardId: task.cardId,
            user: task.userId,
            ...(isId(task.schoolId) ? { school: task.schoolId } : {}),
            seasonId: task.seasonId,
            conversationId: task.conversationId,
            title: task.title,
            state: task.state,
            planExpiresAt: task.planExpiresAt ? new Date(task.planExpiresAt) : undefined,
            steps: task.steps,
            ...(task.head ? { head: task.head } : {}),
            expiresAt: new Date(task.expiresAt),
          },
        },
        { upsert: true }
      );
      return true;
    } catch (err) {
      logger.error(`alter task save: ${err?.message}`);
      return false;
    }
  },
  async get(academyId, taskId) {
    return toTask(await AlterTask(academyId).findOne({ taskId: String(taskId || "") }).lean());
  },
  async close(academyId, taskId, state) {
    const out = await AlterTask(academyId).updateOne({ taskId: String(taskId || ""), state: "open" }, { $set: { state } });
    return (out?.modifiedCount || 0) > 0;
  },
  async closeConversations(academyId, userId, conversationIds) {
    if (!isId(userId)) return 0;
    const out = await AlterTask(academyId).updateMany(
      { user: userId, state: "open", conversationId: { $in: conversationIds } },
      { $set: { state: "dropped" } }
    );
    return out?.modifiedCount || 0;
  },
  async listOpen(academyId, userId, limit) {
    if (!isId(userId)) return [];
    const rows = await AlterTask(academyId).find({ user: userId, state: "open" }).sort({ updatedAt: -1 }).limit(limit).lean();
    return rows.map(toTask);
  },
};
