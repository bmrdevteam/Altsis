/**
 * Alter 대화에 첨부한 파일을 양식 응답의 파일 칸에 넣을 수 있게 양식 첨부 경로로 복사한다.
 * Alter 첨부(`{학원}/alter/{학기}/…`)는 대화를 지우면 함께 정리될 수 있어, 응답에는 복사본(`{학원}/forms/…`)을 건다.
 * 본인 대화에 올린 첨부만 복사한다(같은 버킷을 학원·사용자가 함께 쓰므로 key만 믿지 않는다).
 */
import { AlterError } from "../alter/core/errors.js";

const randomText = () => {
  const chars = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let out = "";
  for (let i = 0; i < 12; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
};

const stampText = (now = new Date()) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
};

const extOf = (name) => {
  const raw = String(name || "").toLowerCase().split(".").pop() || "";
  return /^[a-z0-9]{1,10}$/.test(raw) && raw !== String(name || "").toLowerCase() ? raw : "bin";
};

/** 이 학원·학기의 Alter 첨부 경로인지 */
export const isOwnAlterAttachmentKey = (key, academyId, seasonId) => {
  const text = String(key || "");
  return Boolean(academyId && seasonId) && text.startsWith(`${academyId}/alter/${seasonId}/`) && !text.includes("..");
};

/**
 * @param {{ academyId: string, userId: string, seasonId: string, key: string, name?: string }} input
 * @param {{ findOwnerOf: (key: string) => Promise<{ user: any, name?: string, mimeType?: string } | null>,
 *   head: (key: string) => Promise<{ size: number, contentType?: string }>,
 *   copy: (from: string, to: string) => Promise<void>,
 *   chargeStorage: (bytes: number) => Promise<void>, now?: Date }} deps
 */
export const copyAlterAttachmentToForm = async (input, deps) => {
  const { academyId, userId, seasonId, key } = input;
  if (!isOwnAlterAttachmentKey(key, academyId, seasonId)) {
    throw new AlterError("INVALID_INPUT", 400, "이 학기 Alter 대화에 올린 첨부만 양식에 넣을 수 있습니다.");
  }
  const owner = await deps.findOwnerOf(key);
  if (!owner || String(owner.user) !== String(userId)) {
    throw new AlterError("NOT_FOUND", 404, "내 Alter 대화에서 그 첨부를 찾지 못했습니다. 파일을 양식 칸에 직접 올려 주세요.");
  }
  const head = await deps.head(key);
  const size = Math.max(0, Number(head?.size) || 0);
  if (size > 20 * 1024 * 1024) throw new AlterError("LIMIT_REACHED", 400, "양식 첨부는 20MB까지만 넣을 수 있습니다.");
  await deps.chargeStorage(size);
  const name = String(owner.name || input.name || "첨부").slice(0, 200);
  const to = `${academyId}/forms/${stampText(deps.now)}_${randomText()}.${extOf(name)}`;
  await deps.copy(key, to);
  return {
    originalName: name,
    key: to,
    mimeType: owner.mimeType || head?.contentType || "application/octet-stream",
    size,
  };
};

/** 실제 저장소·DB로 복사한다. S3·모델은 쓸 때 읽는다(시험에서 환경 없이 이 파일을 읽을 수 있게). */
export const copyAlterAttachmentToFormLive = async (input) => {
  const [{ fileBucket, fileS3 }, { AlterMessage }, { AlterConversation }, { assertAndIncrementStorage }] = await Promise.all([
    import("../_s3/fileBucket.js"),
    import("../models/AlterMessage.js"),
    import("../models/AlterConversation.js"),
    import("./academyStorage.js"),
  ]);
  const { academyId } = input;
  return copyAlterAttachmentToForm(input, {
    findOwnerOf: async (key) => {
      const message = await AlterMessage(academyId)
        .findOne({ role: "user", "attachments.key": key })
        .select("conversation attachments")
        .lean();
      if (!message) return null;
      const conversation = await AlterConversation(academyId).findById(message.conversation).select("user").lean();
      if (!conversation) return null;
      const att = (message.attachments || []).find((a) => a?.key === key) || {};
      return { user: conversation.user, name: att.name, mimeType: att.mimeType };
    },
    head: async (key) => {
      const out = await fileS3.headObject({ Bucket: fileBucket, Key: key }).promise();
      return { size: out.ContentLength, contentType: out.ContentType };
    },
    copy: async (from, to) => {
      await fileS3
        .copyObject({ Bucket: fileBucket, CopySource: encodeURI(`${fileBucket}/${from}`), Key: to, ACL: "private" })
        .promise();
    },
    chargeStorage: (bytes) => assertAndIncrementStorage(academyId, bytes),
  });
};
