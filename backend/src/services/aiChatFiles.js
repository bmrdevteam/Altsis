/**
 * AI 대화(Alter와 활동 챗봇)에 붙인 파일을 대화와 함께 지우는 일. 다른 대화가 함께 쓰는 파일은 남긴다.
 */
import { deleteDriveFiles, storedSize } from "../_s3/driveFiles.js";
import { AIChatMessage } from "../models/AIChatMessage.js";
import { AlterMessage } from "../models/AlterMessage.js";
import { incrementStorageUsage } from "./academyStorage.js";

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
