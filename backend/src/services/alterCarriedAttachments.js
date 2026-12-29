/**
 * 앞 턴에 첨부한 글 파일을 이번 턴에도 읽게 한다.
 *
 * 글 첨부의 내용은 첨부한 그 턴에만 모델·도구에 간다(대화에는 이름과 열쇠만 남는다).
 * 그래서 Alter가 "어느 항목에 넣을까요?"라고 되물은 뒤 사용자가 "수행평가"라고만 답하면 표가 사라졌다.
 * 이번 턴에 글 첨부가 없으면, 이 대화의 바로 앞 사용자 말 두 개 가운데 가장 최근에 글 파일을 첨부한 말의 파일을 다시 읽는다.
 */
import { logger } from "../log/logger.js";
import { AlterConversation } from "../models/AlterConversation.js";
import { AlterMessage } from "../models/AlterMessage.js";
import { processAlterUpload } from "./alterAttachments.js";
import { SOURCE_KINDS, sourcesIn } from "../alter/core/priorSources.js";
import { webAppFromDraft } from "../alter/core/webApp.js";
import { openCardFrom } from "../alter/core/openCard.js";
import { loadRecord } from "../alter/skills/confirmationStore.js";

const isId = (value) => /^[a-f0-9]{24}$/i.test(String(value || ""));

/** 다시 읽을 앞 사용자 말 수. 되묻고 답하는 한두 턴만 잇고, 오래된 표가 다른 일에 끼지 않게 짧게 둔다. */
export const CARRY_USER_TURNS = 2;
const MAX_FILES = 3;
/** 앞 발표·시트·홈페이지를 찾을 초안 답 수 */
const SOURCE_TURNS = 6;

/** 이 사용자의 대화에서 바로 앞 사용자 말들 가운데 가장 최근 글 첨부(열쇠). 이번 턴 말을 저장하기 전에 부른다. */
export const recentTextAttachmentKeys = async ({ academyId, userId, conversationId, turns = CARRY_USER_TURNS }) => {
  if (!academyId || !userId || !isId(conversationId)) return [];
  const owned = await AlterConversation(academyId).exists({ _id: conversationId, user: userId, isDeleted: false });
  if (!owned) return [];
  const rows = await AlterMessage(academyId)
    .find({ conversation: conversationId, role: "user", isDeleted: { $ne: true } })
    .sort({ createdAt: -1 })
    .limit(turns)
    .select("attachments")
    .lean();
  for (const row of rows) {
    const texts = (row?.attachments || []).filter((one) => one?.kind === "text" && one?.key);
    if (texts.length) return texts.slice(0, MAX_FILES);
  }
  return [];
};

/** 이 학원 Alter 첨부 경로의 글 파일만 S3에서 다시 읽는다. 읽지 못한 파일은 뺀다. */
export const readTextAttachments = async (attachments, academyId, { getObject, maxChars } = {}) => {
  const prefix = `${academyId}/alter/`;
  const out = [];
  let read = getObject;
  for (const one of (Array.isArray(attachments) ? attachments : []).slice(0, MAX_FILES)) {
    const key = String(one?.key || "");
    if (one?.kind !== "text" || !academyId || !key.startsWith(prefix) || key.includes("..")) continue;
    try {
      if (!read) {
        const { fileBucket, fileS3 } = await import("../_s3/fileBucket.js");
        read = (Key) => fileS3.getObject({ Bucket: fileBucket, Key }).promise();
      }
      const obj = await read(key);
      const buffer = Buffer.isBuffer(obj?.Body) ? obj.Body : Buffer.from(obj?.Body || "");
      const file = await processAlterUpload({ buffer, mimeType: one.mimeType, originalName: one.name, fileKey: key, maxChars });
      if (file?.kind === "text" && file.text) out.push({ kind: "text", name: file.name, text: file.text, carried: true });
    } catch (err) {
      logger.warn(`alter carried attachment skipped: ${String(err?.message || err).slice(0, 120)}`);
    }
  }
  return out;
};

/**
 * 이번 턴에 글 첨부가 없을 때만 앞 턴의 글 첨부를 다시 읽어 돌려준다. 실패해도 턴은 그대로 돈다.
 * @returns {Promise<Array<{ kind: "text", name: string, text: string, carried: true }>>}
 */
export const carriedTextAttachments = async ({ academyId, userId, conversationId, attachments, getObject } = {}) => {
  if (!conversationId) return [];
  if ((Array.isArray(attachments) ? attachments : []).some((one) => one?.kind === "text")) return [];
  try {
    const keys = await recentTextAttachmentKeys({ academyId, userId, conversationId });
    return keys.length ? await readTextAttachments(keys, academyId, { getObject }) : [];
  } catch (err) {
    logger.warn(`alter carried attachments: ${String(err?.message || err).slice(0, 120)}`);
    return [];
  }
};

/** 앞 사진을 다시 볼 사용자 말 수. "위에 첨부한 사진에서 5번만"처럼 한두 번 더 묻는 일이 흔하다. */
export const CARRY_IMAGE_TURNS = 4;

/**
 * 이번 턴에 사진이 없으면 바로 앞 사용자 말들 가운데 가장 최근 사진(열쇠만)을 돌려준다.
 * 사진은 첨부한 그 턴에만 모델에 가서 "위쪽에 첨부한 이미지에서 5번만"이 "못 읽습니다"가 됐다(#731).
 * 이 학원 Alter 첨부 경로의 사진만 준다. 내용은 부르는 쪽이 읽는다.
 */
export const carriedImageAttachments = async ({ academyId, userId, conversationId, attachments } = {}) => {
  if (!academyId || !userId || !isId(conversationId)) return [];
  if ((Array.isArray(attachments) ? attachments : []).some((one) => one?.kind === "image")) return [];
  try {
    const owned = await AlterConversation(academyId).exists({ _id: conversationId, user: userId, isDeleted: false });
    if (!owned) return [];
    const rows = await AlterMessage(academyId)
      .find({ conversation: conversationId, role: "user", isDeleted: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(CARRY_IMAGE_TURNS)
      .select("attachments")
      .lean();
    const prefix = `${academyId}/alter/`;
    for (const row of rows) {
      const images = (row?.attachments || []).filter((one) => {
        const key = String(one?.key || "");
        return one?.kind === "image" && key.startsWith(prefix) && !key.includes("..");
      });
      if (images.length) {
        return images.slice(0, MAX_FILES).map((one) => ({
          kind: "image",
          name: String(one.name || "사진"),
          key: String(one.key),
          mimeType: String(one.mimeType || "image/jpeg"),
          carried: true,
        }));
      }
    }
    return [];
  } catch (err) {
    logger.warn(`alter carried images: ${String(err?.message || err).slice(0, 120)}`);
    return [];
  }
};

/** 앞 양식 초안을 찾을 Alter 답 수. 만들고 두세 번 고치는 흐름을 잇는다. */
export const CARRY_FORM_DRAFT_TURNS = 6;

/**
 * 이 대화에서 가장 최근에 만든 관리자 양식 초안(블록 전체). 없으면 null.
 * 양식 초안은 카드에만 있고 대화 기록 글에는 없어, 채팅에서 "방금 초안에서 … 바꿔"라고 하면
 * 고칠 바탕을 못 찾았다(#804). 서버가 저장한 초안을 그대로 읽으므로 화면이 보낸 값을 믿지 않는다.
 */
export const carriedFormDraft = async ({ academyId, userId, conversationId } = {}) => {
  if (!academyId || !userId || !isId(conversationId)) return null;
  try {
    const owned = await AlterConversation(academyId).exists({ _id: conversationId, user: userId, isDeleted: false });
    if (!owned) return null;
    const rows = await AlterMessage(academyId)
      .find({ conversation: conversationId, role: "assistant", isDeleted: { $ne: true }, "draft.kind": "form" })
      .sort({ createdAt: -1 })
      .limit(CARRY_FORM_DRAFT_TURNS)
      .select("draft")
      .lean();
    for (const row of rows) {
      const draft = row?.draft;
      if (draft?.writeMode === "refine" || !Array.isArray(draft?.blocks) || !draft.blocks.length) continue;
      return { title: String(draft.title || ""), formType: String(draft.formType || ""), blocks: draft.blocks };
    }
    return null;
  } catch (err) {
    logger.warn(`alter carried form draft: ${String(err?.message || err).slice(0, 120)}`);
    return null;
  }
};

/**
 * 같은 대화에서 마지막으로 만든 웹 앱(웹 문서 초안). 웹 앱 고치기 도구(edit_web_app)가 이것을 고친다(alter/core/webApp.js).
 * 화면이 보낸 기록 줄이 아니라 서버가 저장한 초안을 읽는다(2026-12-19 성경 읽기 앱: 기록 줄 짐작이 갈렸다).
 */
export const carriedWebApp = async ({ academyId, userId, conversationId } = {}) => {
  if (!academyId || !userId || !isId(conversationId)) return null;
  try {
    const owned = await AlterConversation(academyId).exists({ _id: conversationId, user: userId, isDeleted: false });
    if (!owned) return null;
    const row = await AlterMessage(academyId)
      .findOne({ conversation: conversationId, role: "assistant", isDeleted: { $ne: true }, "draft.docType": "web" })
      .sort({ createdAt: -1 })
      .select("draft")
      .lean();
    const app = webAppFromDraft(row?.draft);
    return app ? { title: app.title, html: app.html, version: app.version } : null;
  } catch (err) {
    logger.warn(`alter carried web app: ${String(err?.message || err).slice(0, 120)}`);
    return null;
  }
};

/** 같은 대화에서 만든 발표·시트·홈페이지 초안을 종류마다 마지막 것 하나씩(alter/core/priorSources.js). 없으면 null */
export const carriedSources = async ({ academyId, userId, conversationId } = {}) => {
  if (!academyId || !userId || !isId(conversationId)) return null;
  try {
    const owned = await AlterConversation(academyId).exists({ _id: conversationId, user: userId, isDeleted: false });
    if (!owned) return null;
    const kinds = { $in: SOURCE_KINDS };
    const rows = await AlterMessage(academyId)
      .find({ conversation: conversationId, role: "assistant", isDeleted: { $ne: true }, $or: [{ "draft.kind": kinds }, { "draft.earlier.kind": kinds }] })
      .sort({ createdAt: -1 })
      .limit(SOURCE_TURNS)
      .select("draft")
      .lean();
    const found = Object.assign({}, ...rows.reverse().map((row) => sourcesIn(row.draft)));
    return Object.keys(found).length ? found : null;
  } catch (err) {
    logger.warn(`alter carried sources: ${String(err?.message || err).slice(0, 120)}`);
    return null;
  }
};

/** 같은 대화에서 디자인을 입혀 준 마지막 문서(초안의 dressed). 편집 화면이 없는 곳에서 이어 고쳐도 디자인이 남게 한다(alter/tools/lib/openDesign.js). */
export const carriedDressed = async ({ academyId, userId, conversationId } = {}) => {
  if (!academyId || !userId || !isId(conversationId)) return "";
  try {
    const owned = await AlterConversation(academyId).exists({ _id: conversationId, user: userId, isDeleted: false });
    if (!owned) return "";
    const row = await AlterMessage(academyId)
      .findOne({ conversation: conversationId, role: "assistant", isDeleted: { $ne: true }, "draft.dressed": { $type: "string" } })
      .sort({ createdAt: -1 })
      .select("draft.dressed")
      .lean();
    return row?.draft?.dressed || "";
  } catch (err) {
    logger.warn(`alter carried design: ${String(err?.message || err).slice(0, 120)}`);
    return "";
  }
};

/** 추천 글을 찾을 Alter 답 수. 사용자 말은 앞 대화까지 거슬러 보므로(처음 요청·판단기의 앞말) 넉넉히 둔다. */
export const CARRY_NEXT_ASKS = 20;

/**
 * 이 대화에서 Alter가 낸 추천 글들(alter/core/nextAsk.js). 사용자 말 가운데 추천에서 온 부분을 가르는 데 쓴다.
 * 다른 앞 자료와 달리 못 읽었다고 넘어가지 않는다: 모르고 지나가면 추천이 사용자가 직접 시킨 말이 된다. 지운 대화도 본다.
 */
export const carriedNextAsks = async ({ academyId, userId, conversationId } = {}) => {
  if (!academyId || !userId || !isId(conversationId)) return [];
  const owned = await AlterConversation(academyId).exists({ _id: conversationId, user: userId });
  if (!owned) return [];
  const rows = await AlterMessage(academyId)
    .find({ conversation: conversationId, role: "assistant", nextAsk: { $type: "string" } })
    .sort({ createdAt: -1 })
    .limit(CARRY_NEXT_ASKS)
    .select("nextAsk")
    .lean();
  return rows.map((row) => row.nextAsk);
};

/** 누르지 않은 카드를 찾을 Alter 답 수. 카드를 보고 한두 번 묻고 나서 고치는 흐름을 잇는다. */
export const CARRY_CARD_TURNS = 3;

/**
 * 이 대화에서 가장 최근의 누르지 않은 확인 카드와 담긴 값(alter/core/openCard.js). 없으면 null.
 * 값은 화면이 보낸 것이 아니라 서버의 카드 기록에서 읽는다. cardId는 저장하지 않는 측정이 서버 안에서 넘긴다.
 */
export const carriedOpenCard = async ({ academyId, userId, conversationId, cardId = "" } = {}) => {
  if (!academyId || !userId || (!cardId && !isId(conversationId))) return null;
  try {
    if (cardId) return openCardFrom(await loadRecord(academyId, String(cardId)), { userId });
    const owned = await AlterConversation(academyId).exists({ _id: conversationId, user: userId, isDeleted: false });
    if (!owned) return null;
    const rows = await AlterMessage(academyId)
      .find({ conversation: conversationId, role: "assistant", isDeleted: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(CARRY_CARD_TURNS)
      .select("confirmation")
      .lean();
    const id = rows.map((row) => row?.confirmation?.id).find(Boolean);
    return id ? openCardFrom(await loadRecord(academyId, String(id)), { userId }) : null;
  } catch (err) {
    logger.warn(`alter carried card: ${String(err?.message || err).slice(0, 120)}`);
    return null;
  }
};
