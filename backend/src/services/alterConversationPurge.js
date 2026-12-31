/**
 * 하루 한 번: 지운 지 30일이 지난 Alter 대화를 실제로 지운다(기간과 표시는 alterConversationTrash.js).
 * 대화에 든 글이 남는 곳을 함께 지운다: 첨부 파일 → 확인 카드 → 메시지 → 대화.
 * 대화를 맨 나중에 지우므로 중간에 끊겨도 다음 날 이어서 하고, 다시 돌려도 결과가 같다.
 * 진행 중 작업(AlterTask)은 스스로 30일 뒤 지워진다. 사용자가 따로 저장한 것(기억, 앱 링크, 양식에 넣은 첨부 사본)은 남는다.
 */
import cron from "node-cron";
import { conn } from "../_database/mongodb/index.js";
import { client } from "../_database/redis/index.js";
import { deleteDriveFiles, storedSize } from "../_s3/driveFiles.js";
import { logger } from "../log/logger.js";
import { AIChatMessage } from "../models/AIChatMessage.js";
import { AlterConfirmation } from "../models/AlterConfirmation.js";
import { AlterConversation } from "../models/AlterConversation.js";
import { AlterMessage } from "../models/AlterMessage.js";
import { incrementStorageUsage } from "./academyStorage.js";

const LOCK_SECONDS = 6 * 60 * 60;
/** 한 번에 읽는 대화 수 */
const BATCH = 200;

const dueFilter = (now) => ({ isDeleted: true, purgeAt: { $lte: now } });

/**
 * 이 대화의 첨부로 지워도 되는 키인가. 메시지의 키는 화면이 보낸 값이라 그대로 믿지 않는다:
 * 이 학원의 Alter 첨부 자리여야 하고, 만든 그림이면 대화 주인의 자리여야 한다.
 */
export const isOwnKey = (academyId, userId, key) => {
  const prefix = `${academyId}/alter/`;
  if (!key.startsWith(prefix) || key.includes("..")) return false;
  const rest = key.slice(prefix.length);
  return !rest.startsWith("generated/") || rest.startsWith(`generated/${userId}/`);
};

/** 지우지 않을 다른 대화나 활동 챗봇이 함께 쓰는 키. conversations·sessions는 지금 지우는 것이다. */
export const keysInUse = async (academyId, keys, { conversations = [], sessions = [] }) => {
  if (!keys.length) return new Set();
  const used = { "attachments.key": { $in: keys } };
  const found = await Promise.all([
    AlterMessage(academyId).distinct("attachments.key", { ...used, conversation: { $nin: conversations } }),
    AIChatMessage(academyId).distinct("attachments.key", { ...used, session: { $nin: sessions } }),
  ]);
  return new Set(found.flat());
};

export const deleteFiles = async (academyId, keys) => {
  if (!keys.length) return;
  const sizes = await Promise.all(keys.map((key) => storedSize(key)));
  await deleteDriveFiles(keys);
  await incrementStorageUsage(academyId, -sizes.reduce((sum, size) => sum + (size || 0), 0));
};

/** 대화마다 첨부 키와 확인 카드 id를 모은다. */
const contentsOf = async (academyId, conversations) => {
  const byId = new Map(conversations.map((row) => [String(row._id), { keys: new Set(), cards: new Set() }]));
  const rows = await AlterMessage(academyId)
    .find({ conversation: { $in: conversations.map((row) => row._id) } })
    .select("conversation attachments.key confirmation.id")
    .lean();
  for (const row of rows) {
    const contents = byId.get(String(row.conversation));
    for (const { key } of row.attachments || []) if (key) contents.keys.add(key);
    if (row.confirmation?.id) contents.cards.add(String(row.confirmation.id));
  }
  return byId;
};

const purgeOne = async (academyId, conversation, { keys, cards }, now) => {
  await deleteFiles(academyId, keys);
  // 첫 턴의 카드는 대화가 생기기 전에 만들어져 conversationId가 비어 있다. 메시지에 적힌 카드 id로도 찾는다.
  await AlterConfirmation(academyId).deleteMany({
    user: conversation.user,
    $or: [{ conversationId: String(conversation._id) }, { confirmationId: { $in: cards } }],
  });
  await AlterMessage(academyId).deleteMany({ conversation: conversation._id });
  await AlterConversation(academyId).deleteOne({ _id: conversation._id, ...dueFilter(now) });
};

/**
 * 한 학원에서 기한이 지난 대화를 지운다. 하나가 실패해도 나머지는 한다. 남은 것은 다음 날 다시 잡힌다.
 * @returns {Promise<number>} 지운 대화 수
 */
export const purgeDeletedConversations = async (academyId, now = new Date()) => {
  let purged = 0;
  let after = null;
  for (;;) {
    const batch = await AlterConversation(academyId)
      .find({ ...dueFilter(now), ...(after ? { _id: { $gt: after } } : {}) })
      .sort({ _id: 1 })
      .limit(BATCH)
      .select("user")
      .lean();
    if (!batch.length) return purged;
    after = batch[batch.length - 1]._id;
    const contents = await contentsOf(academyId, batch);
    const allKeys = [...contents.values()].flatMap(({ keys }) => [...keys]);
    const inUse = await keysInUse(academyId, allKeys, { conversations: batch.map((row) => row._id) });
    for (const conversation of batch) {
      const { keys, cards } = contents.get(String(conversation._id));
      const own = [...keys].filter((key) => isOwnKey(academyId, String(conversation.user), key) && !inUse.has(key));
      try {
        await purgeOne(academyId, conversation, { keys: own, cards: [...cards] }, now);
        purged += 1;
      } catch (err) {
        logger.error(`alter conversation purge failed (${academyId}): ${err.message}`);
      }
    }
  }
};

/** 서버가 여러 대여도 한 곳만 돈다(Redis). */
export const runConversationPurge = async (now = new Date()) => {
  try {
    if (!(await client.v4.set("alter-conversation-purge", "1", { NX: true, EX: LOCK_SECONDS }))) return;
    for (const academyId of Object.keys(conn).filter((id) => id !== "root")) await purgeDeletedConversations(academyId, now);
  } catch (err) {
    logger.error(`alter conversation purge failed: ${err.message}`);
  }
};

/** 매일 04:05(서버 시각). 시험에서는 돌리지 않는다. */
export const startConversationPurge = () => {
  if (String(process.env.NODE_ENV || "").trim() === "test") return;
  cron.schedule("5 4 * * *", () => runConversationPurge());
};
