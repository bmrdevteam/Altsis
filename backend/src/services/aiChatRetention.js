/**
 * 학교가 정한 보관 기간이 지난 AI 대화를 지운다(셈은 utils/aiChatRetention.js).
 *  - Alter 대화: 지운 대화로 표시만 한다. 첨부·메시지까지 실제로 지우는 일은 services/alterConversationPurge.js가 이어서 한다.
 *  - 활동 챗봇 대화: 첨부 → 응답에 남은 요약 → 메시지 → 대화. 대화를 맨 나중에 지우므로 끊겨도 다음 날 이어서 한다.
 * 기간을 정하지 않은 학교의 대화와, 마지막으로 쓴 때가 적히지 않은 대화는 건드리지 않는다.
 */
import cron from "node-cron";
import { conn } from "../_database/mongodb/index.js";
import { client } from "../_database/redis/index.js";
import { logger } from "../log/logger.js";
import { AIChatMessage } from "../models/AIChatMessage.js";
import { AIChatSession } from "../models/AIChatSession.js";
import { AlterConversation } from "../models/AlterConversation.js";
import { AltSheetRow } from "../models/AltSheetRow.js";
import { Board } from "../models/Board.js";
import { School } from "../models/School.js";
import { Season } from "../models/Season.js";
import { isRetentionServer, retentionCutoff, retentionExpiry, retentionSoonCutoff } from "../utils/aiChatRetention.js";
import { deleteFiles, isOwnKey, keysInUse } from "./alterConversationPurge.js";

const LOCK_SECONDS = 6 * 60 * 60;
const BATCH = 200;

/** 이 학교의 Alter 대화. 학교가 적히기 전에 만든 대화는 학기로 찾는다. */
const alterFilter = async (academyId, school, cutoff) => ({
  isDeleted: { $ne: true },
  lastMessageAt: { $lte: cutoff },
  $or: [{ school }, { school: null, season: { $in: await Season(academyId).distinct("_id", { school }) } }],
});
const formChatFilter = async (academyId, school, cutoff) => ({
  form: { $exists: true },
  lastMessageAt: { $lte: cutoff },
  board: { $in: await Board(academyId).distinct("_id", { school }) },
});

const expireAlter = async (academyId, school, cutoff, now) => {
  const { modifiedCount } = await AlterConversation(academyId).updateMany(await alterFilter(academyId, school, cutoff), {
    $set: { isDeleted: true, status: "idle", active: false, purgeAt: now },
  });
  return modifiedCount || 0;
};

/** 응답에 남은 요약에는 학생이 한 말이 들어 있다. 몇 번 나눴는지만 남긴다. 낸 때는 그대로 둔다. */
const forgetInRow = async (academyId, session, now) => {
  if (!session.row || !session.fieldId) return;
  const at = `data.${session.fieldId}`;
  await AltSheetRow(academyId).updateOne(
    { _id: session.row, [`${at}.sessionId`]: String(session._id) },
    { $set: { [at]: { expiredAt: now.toISOString(), studentMessageCount: Number(session.studentMessageCount || 0) } } },
    { timestamps: false }
  );
};

const expireFormChat = async (academyId, session, cutoff, now) => {
  const keys = (await AIChatMessage(academyId).distinct("attachments.key", { session: session._id })).filter(Boolean);
  const used = await keysInUse(academyId, keys, { sessions: [session._id] });
  await deleteFiles(academyId, keys.filter((key) => isOwnKey(academyId, String(session.student), key) && !used.has(key)));
  await forgetInRow(academyId, session, now);
  await AIChatMessage(academyId).deleteMany({ session: session._id });
  await AIChatSession(academyId).deleteOne({ _id: session._id, lastMessageAt: { $lte: cutoff } });
};

const expireFormChats = async (academyId, school, cutoff, now) => {
  const filter = await formChatFilter(academyId, school, cutoff);
  let expired = 0;
  let after = null;
  for (;;) {
    const batch = await AIChatSession(academyId)
      .find({ ...filter, ...(after ? { _id: { $gt: after } } : {}) })
      .sort({ _id: 1 })
      .limit(BATCH)
      .lean();
    if (!batch.length) return expired;
    after = batch[batch.length - 1]._id;
    for (const session of batch) {
      try {
        await expireFormChat(academyId, session, cutoff, now);
        expired += 1;
      } catch (err) {
        logger.error(`form ai chat retention failed (${academyId}): ${err.message}`);
      }
    }
  }
};

/** 한 학원에서 기간이 지난 대화를 지운다. 켜 두지 않은 서버에서는 아무것도 하지 않는다. */
export const expireAiChats = async (academyId, now = new Date()) => {
  const counts = { alter: 0, formChat: 0 };
  if (!isRetentionServer()) return counts;
  const schools = await School(academyId).find({ "aiConfig.retention": { $exists: true } }).select("aiConfig.retention").lean();
  for (const { _id, aiConfig } of schools) {
    const alter = retentionCutoff(aiConfig?.retention?.alter, now);
    const formChat = retentionCutoff(aiConfig?.retention?.formChat, now);
    if (alter) counts.alter += await expireAlter(academyId, _id, alter, now);
    if (formChat) counts.formChat += await expireFormChats(academyId, _id, formChat, now);
  }
  return counts;
};

/** 서버가 여러 대여도 한 곳만 돈다(Redis). */
const runAiChatRetention = async (now = new Date()) => {
  try {
    if (!(await client.v4.set("ai-chat-retention", "1", { NX: true, EX: LOCK_SECONDS }))) return;
    for (const academyId of Object.keys(conn).filter((id) => id !== "root")) await expireAiChats(academyId, now);
  } catch (err) {
    logger.error(`ai chat retention failed: ${err.message}`);
  }
};

/** 매일 03:45(서버 시각). 지운 대화를 비우는 04:05보다 먼저 돈다. */
export const startAiChatRetention = () => {
  if (!isRetentionServer()) return;
  cron.schedule("45 3 * * *", () => runAiChatRetention());
};

/** 관리 화면에 보일 것: 이 서버가 지우는지와, 30일 안에 지워질 대화 수. */
export const retentionInfo = async (academyId, school, now = new Date()) => {
  const retention = school.aiConfig?.retention;
  const alter = retentionSoonCutoff(retention?.alter, now);
  const formChat = retentionSoonCutoff(retention?.formChat, now);
  const [alterSoon, formChatSoon] = await Promise.all([
    alter ? AlterConversation(academyId).countDocuments(await alterFilter(academyId, school._id, alter)) : 0,
    formChat ? AIChatSession(academyId).countDocuments(await formChatFilter(academyId, school._id, formChat)) : 0,
  ]);
  return { deletes: isRetentionServer(), soon: { alter: alterSoon, formChat: formChatSoon } };
};

/** 대화 목록에 지워질 때(expiresAt)를 붙인다. 30일 안에 지워질 것만, 실제로 지우는 서버에서만. */
export const withExpiry = async (academyId, schoolId, kind, rows, now = new Date()) => {
  if (!isRetentionServer() || !schoolId || !rows.length) return rows;
  const school = await School(academyId).findById(schoolId).select("aiConfig.retention").lean();
  const rule = school?.aiConfig?.retention?.[kind];
  return rows.map((row) => {
    const expiresAt = retentionExpiry(rule, row.lastMessageAt, now);
    return expiresAt ? { ...row, expiresAt } : row;
  });
};
