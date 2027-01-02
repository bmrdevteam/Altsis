/**
 * Navbar Alter 대화 저장 서비스
 */
import { logger } from "../log/logger.js";
import { schoolOfPlace } from "../alter/core/place.js";
import { liveStatus, notLiveWorkingFilter } from "../alter/core/workingLease.js";
import { thinkingField } from "../alter/core/thinkingSteps.js";
import { cleanSayList } from "../alter/core/say.js";
import { normalizeAskCard } from "./alterAskCard.js";
import mongoose from "mongoose";
import { AlterConversation } from "../models/AlterConversation.js";
import { AlterMessage } from "../models/AlterMessage.js";
import { Season } from "../models/index.js";
import { FIELD_REQUIRED, __NOT_FOUND } from "../messages/index.js";
import { signUrlForView } from "../_s3/fileBucket.js";
import { normalizeAlterGuideLinks } from "./alterGuideLinks.js";
import { withSpentCards } from "./alterConfirmations.js";
import { deletedFields } from "./alterConversationTrash.js";
import { reuseUnansweredAsk } from "./alterRepeatedAsk.js";

const normalizeStoredAttachments = (attachments = []) =>
  (Array.isArray(attachments) ? attachments : [])
    .filter((a) => a && (a.kind === "text" || a.kind === "image"))
    .slice(0, 10)
    .map((a) => ({
      kind: a.kind,
      name: String(a.name || "첨부").slice(0, 200),
      key: String(a.key || "").slice(0, 500),
      mimeType: String(a.mimeType || "").slice(0, 100),
    }))
    .filter((a) => a.kind === "text" || a.key);

export const withPreviewUrls = (rows, academyId) => {
  const prefix = `${academyId}/alter/`;
  return (rows || []).map((row) => {
    const attachments = (row.attachments || []).map((a) => {
      if (a?.kind === "image" && a?.key && String(a.key).startsWith(prefix)) {
        try {
          return {
            ...a,
            previewUrl: signUrlForView(a.key, 3600),
          };
        } catch {
          return { ...a };
        }
      }
      return { ...a };
    });
    return { ...row, attachments };
  });
};

const previewOf = (text = "") => {
  const t = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return "";
  return t.length > 80 ? `${t.slice(0, 80)}…` : t;
};

const titleFromMessage = (text = "") => {
  const t = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return "새 대화";
  return t.length > 40 ? `${t.slice(0, 40)}…` : t;
};

/** 화면 이름(contextLabel)으로 만든 제목. 메시지가 없을 때만 쓴다. */
const titleFromContext = (contextLabel, fallbackMessage = "") => {
  const fromCtx = String(contextLabel || "")
    .replace(/\s+/g, " ")
    .trim();
  if (fromCtx) {
    return fromCtx.length > 40 ? `${fromCtx.slice(0, 40)}…` : fromCtx;
  }
  return titleFromMessage(fallbackMessage);
};

/** AlterConversation.pageType enum — 미등록 값은 저장 실패를 피하기 위해 general로 떨어뜨린다 */
const ALLOWED_PAGE_TYPES = new Set([
  "syllabus-edit",
  "evaluation",
  "archive",
  "document",
  "form-response",
  "activity",
  "form-editor",
  "assessment-grade",
  "deck",
  "spreadsheet",
  "site",
  "guide",
  "general",
  "",
]);

const normalizePageType = (pageType) => {
  if (pageType == null || pageType === "") return pageType || "general";
  const next = String(pageType);
  return ALLOWED_PAGE_TYPES.has(next) ? next : "general";
};

const seasonLabelOf = (season) => {
  if (!season) return "";
  return `${season.year || ""} ${season.term || ""}`.trim();
};

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

/**
 * 조회에 넣기 전에 id 모양을 본다. 모양이 틀린 값이 조회에 들어가면 캐스팅 오류가
 * 서버 오류로 번지므로, 없는 것과 같게 다룬다.
 */
const isId = (value) => OBJECT_ID_RE.test(String(value ?? ""));

const conversationNotFound = () => {
  const err = new Error(__NOT_FOUND("conversation"));
  err.status = 404;
  err.code = __NOT_FOUND("conversation");
  return err;
};

/** 대화가 속한 학기와 학교. 학기 없이 학교에서 나눈 대화면(core/place.js) _id가 없고 학교만 있다. */
const resolveSeasonSchool = async (academyId, seasonId) => {
  const placeSchool = schoolOfPlace(seasonId);
  if (placeSchool) return { school: placeSchool };
  if (!isId(seasonId)) return null;
  return Season(academyId).findById(seasonId).select("school year term").lean();
};

/**
 * 학교 소속 학기 ID 목록 (레거시 school 필드 없는 대화 포함용)
 */
const seasonIdsForSchool = async (academyId, schoolId) => {
  if (!isId(schoolId)) return [];
  const ids = await Season(academyId).distinct("_id", { school: schoolId });
  return ids.map((id) => String(id));
};

/**
 * lastMessageAt + _id 커서보다 오래된 대화만 (최신순 목록의 다음 페이지).
 */

export const olderThanConversationCursor = (before, beforeId) => {
  if (!before) return null;
  const at = new Date(before);
  if (Number.isNaN(at.getTime())) return null;
  const id = beforeId ? String(beforeId) : "";
  if (id && mongoose.Types.ObjectId.isValid(id)) {
    const oid = new mongoose.Types.ObjectId(id);
    return {
      $or: [
        { lastMessageAt: { $lt: at } },
        { lastMessageAt: at, _id: { $lt: oid } },
      ],
    };
  }
  return { lastMessageAt: { $lt: at } };
};

/** 대화 목록 검색어(#746). 글자 그대로 찾는다(정규식 기호를 그대로 쓰면 「(」 하나로 검색이 깨진다). */
export const conversationSearchPattern = (q) => {
  const text = String(q || "").replace(/\s+/g, " ").trim().slice(0, 50);
  if (!text) return null;
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
};

/** 본문에서 찾은 곳 앞뒤 한 줄. 목록 미리보기에 「어디서 걸렸는지」를 보인다. */
export const searchMatchSnippet = (content, pattern, width = 60) => {
  const text = String(content || "").replace(/\s+/g, " ").trim();
  const found = pattern ? text.search(pattern) : -1;
  if (found < 0) return "";
  const start = Math.max(0, found - Math.floor(width / 3));
  const piece = text.slice(start, start + width);
  return `${start > 0 ? "…" : ""}${piece}${start + width < text.length ? "…" : ""}`;
};

/** 검색할 때 본문까지 훑는 최근 대화 수. 그보다 오래된 대화는 제목·화면 이름으로만 찾는다. */
const SEARCH_BODY_CONVERSATIONS = 500;

/**
 * 목록: 사용자 × 학교 (학기 무관). seasonLabel 은 표시용으로 붙인다.
 * q가 있으면 제목·화면 이름·메시지 본문에서 찾는다(#746). 본문에서 걸린 대화는 matchPreview에 그 줄을 붙인다.
 */
export const listAlterConversations = async ({
  academyId,
  userId,
  schoolId,
  seasonId,
  limit = 30,
  before,
  beforeId,
  q,
}) => {
  let school = isId(schoolId) ? String(schoolId) : "";
  if (!school && seasonId) {
    const season = await resolveSeasonSchool(academyId, seasonId);
    school = season?.school ? String(season.school) : "";
  }
  if (!school) {
    const err = new Error(FIELD_REQUIRED("school"));
    err.status = 400;
    throw err;
  }

  const seasonIds = await seasonIdsForSchool(academyId, school);
  const cursor = olderThanConversationCursor(before, beforeId);
  const owned = {
    user: userId,
    isDeleted: false,
    $or: [
      { school },
      ...(seasonIds.length > 0
        ? [
            {
              $and: [
                {
                  $or: [{ school: { $exists: false } }, { school: null }],
                },
                { season: { $in: seasonIds } },
              ],
            },
          ]
        : []),
    ],
  };
  const pattern = conversationSearchPattern(q);
  const matchById = new Map();
  let search = null;
  if (pattern) {
    const recent = await AlterConversation(academyId)
      .find(owned)
      .sort({ lastMessageAt: -1, _id: -1 })
      .limit(SEARCH_BODY_CONVERSATIONS)
      .select("_id")
      .lean();
    const hits = recent.length
      ? await AlterMessage(academyId).aggregate([
          { $match: { conversation: { $in: recent.map((row) => row._id) }, content: pattern } },
          { $sort: { createdAt: 1 } },
          { $group: { _id: "$conversation", content: { $first: "$content" } } },
        ])
      : [];
    for (const hit of hits) matchById.set(String(hit._id), searchMatchSnippet(hit.content, pattern));
    search = {
      $or: [{ title: pattern }, { contextLabel: pattern }, ...(hits.length ? [{ _id: { $in: hits.map((hit) => hit._id) } }] : [])],
    };
  }
  const extra = [cursor, search].filter(Boolean);
  const filter = { ...owned, ...(extra.length ? { $and: extra } : {}) };

  const pageSize = Math.min(100, Math.max(1, Number(limit) || 30));
  const rows = await AlterConversation(academyId)
    .find(filter)
    .sort({ lastMessageAt: -1, updatedAt: -1, _id: -1 })
    .limit(pageSize + 1)
    .lean();
  const hasMore = rows.length > pageSize;
  const page = hasMore ? rows.slice(0, pageSize) : rows;

  const labelSeasonIds = [
    ...new Set(page.map((r) => String(r.season || "")).filter(Boolean)),
  ];
  const seasons =
    labelSeasonIds.length > 0
      ? await Season(academyId)
          .find({ _id: { $in: labelSeasonIds } })
          .select("year term")
          .lean()
      : [];
  const labelById = new Map(
    seasons.map((s) => [String(s._id), seasonLabelOf(s)])
  );

  return {
    conversations: page.map((row) => ({
      ...row,
      status: liveStatus(row),
      school: row.school ? String(row.school) : school,
      season: row.season ? String(row.season) : "",
      seasonLabel: labelById.get(String(row.season)) || "",
      ...(matchById.get(String(row._id)) ? { matchPreview: matchById.get(String(row._id)) } : {}),
    })),
    hasMore,
  };
};

export const createAlterConversation = async ({
  academyId,
  userId,
  seasonId,
  schoolId,
  title = "새 대화",
  pageType = "general",
  contextLabel = "",
  syllabusId = "",
}) => {
  if (!seasonId) {
    const err = new Error(FIELD_REQUIRED("season"));
    err.status = 400;
    throw err;
  }
  const season = await resolveSeasonSchool(academyId, seasonId);
  if (!season) {
    const err = new Error(__NOT_FOUND("season"));
    err.status = 404;
    throw err;
  }
  const school = schoolId || season.school;
  if (!school) {
    const err = new Error(FIELD_REQUIRED("school"));
    err.status = 400;
    throw err;
  }

  const doc = await AlterConversation(academyId).create({
    user: userId,
    school,
    season: season._id,
    title: titleFromContext(contextLabel, title) || "새 대화",
    pageType: normalizePageType(pageType),
    contextLabel: contextLabel || "",
    syllabusId: syllabusId ? String(syllabusId) : "",
    lastMessageAt: new Date(),
    status: "idle",
  });
  const obj = doc.toObject();
  return {
    ...obj,
    seasonLabel: seasonLabelOf(season),
  };
};

export const getOwnedConversation = async ({
  academyId,
  userId,
  conversationId,
}) => {
  if (!conversationId) {
    const err = new Error(FIELD_REQUIRED("conversationId"));
    err.status = 400;
    throw err;
  }
  if (!isId(conversationId)) throw conversationNotFound();
  const doc = await AlterConversation(academyId).findOne({
    _id: conversationId,
    user: userId,
    isDeleted: false,
  });
  if (!doc) throw conversationNotFound();
  return doc;
};

/**
 * 이 사용자의 활성 표시를 끈다. keepId를 주면 그 대화는 건드리지 않는다
 * (이미 활성인 대화를 다시 고를 때 껐다 켜는 사이에 표시가 사라지지 않게).
 */
const clearActiveConversations = async (academyId, userId, schoolId, keepId) => {
  const query = { user: userId, active: true };
  if (schoolId) {
    if (!isId(schoolId)) return;
    query.school = schoolId;
  }
  if (keepId) query._id = { $ne: keepId };
  await AlterConversation(academyId).updateMany(query, { $set: { active: false } });
};

export const getActiveAlterConversation = async ({ academyId, userId, schoolId }) => {
  if (!isId(schoolId)) return null;
  return AlterConversation(academyId)
    .findOne({
      user: userId,
      school: schoolId,
      active: true,
      isDeleted: false,
    })
    .lean();
};

export const setActiveAlterConversation = async ({
  academyId,
  userId,
  schoolId,
  conversationId,
}) => {
  if (!conversationId) {
    await clearActiveConversations(academyId, userId, schoolId);
    return { conversation: null };
  }
  const doc = await getOwnedConversation({ academyId, userId, conversationId });
  if (schoolId && doc.school && String(doc.school) !== String(schoolId)) {
    throw conversationNotFound();
  }
  await clearActiveConversations(academyId, userId, doc.school || schoolId, doc._id);
  doc.active = true;
  doc.lastOpenedAt = new Date();
  await doc.save();
  return { conversation: doc.toObject() };
};

export const listAlterMessages = async ({
  academyId,
  userId,
  conversationId,
  limit = 200,
}) => {
  const conversation = await getOwnedConversation({ academyId, userId, conversationId });
  // 최근 것부터 잘라 시간순으로 돌린다. 오래된 것부터 자르면 긴 대화에서 마지막 답이 빠진다.
  const rows = await AlterMessage(academyId)
    .find({ conversation: conversationId, isDeleted: false })
    .sort({ createdAt: -1 }).limit(Math.min(500, Math.max(1, Number(limit) || 200)))
    .lean();
  const messages = await withPreviewUrls(await withSpentCards(academyId, rows.reverse()), academyId);
  // status: 답을 만드는 중이면 "working". 연결이 끊긴 화면이 서버가 끝냈는지 볼 때 쓴다.
  // conversation: 화면이 목록을 받기 전에 대화를 다시 열 때(패널을 새로 그린 뒤) 제목을 채울 값(#2724).
  const meta = { title: conversation.title, titleCustom: conversation.titleCustom === true, contextLabel: conversation.contextLabel || "", lastSkill: conversation.lastSkill || "" };
  return { messages, status: liveStatus(conversation), conversation: meta };
};

export const renameAlterConversation = async ({
  academyId,
  userId,
  conversationId,
  title,
}) => {
  const doc = await getOwnedConversation({
    academyId,
    userId,
    conversationId,
  });
  const next = String(title || "").trim();
  if (!next) {
    const err = new Error(FIELD_REQUIRED("title"));
    err.status = 400;
    throw err;
  }
  doc.title = titleFromMessage(next);
  doc.titleCustom = true;
  await doc.save();
  return doc.toObject();
};

export const deleteAlterConversation = async ({
  academyId,
  userId,
  conversationId,
}) => {
  const doc = await getOwnedConversation({
    academyId,
    userId,
    conversationId,
  });
  if (liveStatus(doc) === "working") {
    const err = new Error("진행 중인 대화는 삭제할 수 없습니다.");
    err.status = 409;
    throw err;
  }
  Object.assign(doc, deletedFields());
  await doc.save();
  return { ok: true };
};

const BULK_DELETE_MAX = 100;

/**
 * 소유 대화 일괄 삭제(30일 뒤 실제로 지워짐). working 상태는 건너뛴다.
 * @returns {{ deleted: string[], skipped: Array<{ id: string, reason: string }> }}
 */
export const bulkDeleteAlterConversations = async ({
  academyId,
  userId,
  conversationIds = [],
}) => {
  const ids = [
    ...new Set(
      (Array.isArray(conversationIds) ? conversationIds : [])
        .map((id) => String(id || "").trim())
        .filter(Boolean)
    ),
  ].slice(0, BULK_DELETE_MAX);

  if (ids.length === 0) {
    const err = new Error(FIELD_REQUIRED("ids"));
    err.status = 400;
    throw err;
  }

  const skipped = [];
  const queryIds = [];
  for (const id of ids) {
    if (!mongoose.isValidObjectId(id)) {
      skipped.push({ id, reason: "not_found" });
      continue;
    }
    queryIds.push(id);
  }

  const rows =
    queryIds.length > 0
      ? await AlterConversation(academyId)
          .find({
            _id: { $in: queryIds },
            user: userId,
            isDeleted: false,
          })
          .select("_id status workingAt updatedAt")
          .lean()
      : [];

  const found = new Map(rows.map((r) => [String(r._id), r]));
  const deleted = [];

  for (const id of queryIds) {
    const row = found.get(id);
    if (!row) {
      skipped.push({ id, reason: "not_found" });
      continue;
    }
    if (liveStatus(row) === "working") {
      skipped.push({ id, reason: "working" });
      continue;
    }
    deleted.push(id);
  }

  if (deleted.length > 0) {
    await AlterConversation(academyId).updateMany(
      {
        _id: { $in: deleted },
        user: userId,
        isDeleted: false,
        ...notLiveWorkingFilter(),
      },
      { $set: deletedFields() }
    );
  }

  return { deleted, skipped };
};

/** 도는 턴이 살아 있다고 찍는다(core/workingLease.js). 이미 끝난 대화는 건드리지 않는다. */
export const touchAlterConversationWorking = async ({ academyId, userId, conversationId }) =>
  AlterConversation(academyId).updateOne(
    { _id: conversationId, user: userId, status: "working" },
    { $set: { workingAt: new Date() } }
  );

export const setAlterConversationStatus = async ({
  academyId,
  userId,
  conversationId,
  status,
}) => {
  const doc = await getOwnedConversation({
    academyId,
    userId,
    conversationId,
  });
  doc.status = status;
  await doc.save();
  return doc.toObject();
};

/** 답에 붙이는 사용자 정의 스킬 표시. 24자리 id와 40자 이름만 둔다. */
export const normalizeCustomSkillLabel = (value) => {
  const id = typeof value?.id === "string" ? value.id : "";
  const name = typeof value?.name === "string" ? value.name.trim().slice(0, 40) : "";
  return /^[a-f0-9]{24}$/i.test(id) && name ? { id, name } : null;
};

export const SCHEDULE_PROPOSAL_STATUSES = ["pending", "saved", "dismissed"];

const clip = (value, max) => (typeof value === "string" ? value.slice(0, max) : undefined);

/**
 * 모델이 낸 예약 제안을 저장할 모양으로. 알려진 필드만 남기고 길이를 자른다.
 * 저장할 때 이 값을 다시 검증하므로(confirmProposal) 여기서는 모양만 맞춘다.
 */
export const normalizeScheduleProposal = (value) => {
  if (!value || typeof value !== "object" || value.saved === true) return null;
  const id = typeof value.id === "string" && /^[a-f0-9]{32}$/.test(value.id) ? value.id : "";
  if (!id || !["create", "delete"].includes(value.action)) return null;
  const out = { id, status: "pending", action: value.action };
  if (value.action === "delete") {
    out.scheduleId = clip(value.scheduleId, 40) || "";
    // 카드가 어느 예약인지 보여 주는 제목. 예전 대화의 제안에는 없다.
    const title = clip(value.title, 200);
    if (title) out.title = title;
    return out;
  }
  out.title = clip(value.title, 200) || "";
  out.prompt = clip(value.prompt, 4000) || "";
  out.timezone = clip(value.timezone, 64) || "";
  out.trigger = value.trigger === "event" ? "event" : "time";
  // 낱말 판정이 막은 예약 내용을 판단기가 조회로 확인한 제안(tools/defs/manageSchedule.tool.js). 저장할 때 낱말 판정을 다시 하지 않는다(#2749).
  if (value.readOnlyJudged === true) out.readOnlyJudged = true;
  if (value.schedule && typeof value.schedule === "object") {
    out.schedule = {
      kind: clip(value.schedule.kind, 20),
      time: clip(value.schedule.time, 10),
      weekdays: Array.isArray(value.schedule.weekdays)
        ? value.schedule.weekdays.filter((d) => Number.isInteger(d)).slice(0, 7)
        : undefined,
      onceAt: clip(value.schedule.onceAt, 40),
    };
  }
  if (value.event && typeof value.event === "object") {
    out.event = {
      types: Array.isArray(value.event.types)
        ? value.event.types.filter((t) => typeof t === "string").map((t) => t.slice(0, 60)).slice(0, 20)
        : [],
      debounceMs: Number.isFinite(Number(value.event.debounceMs)) ? Number(value.event.debounceMs) : undefined,
      dmOptIn: value.event.dmOptIn === true,
    };
  }
  return JSON.parse(JSON.stringify(out));
};

/** 본인 대화에 있는 예약 제안 하나. 없거나 남의 것이면 404. */
export const findScheduleProposal = async ({ academyId, userId, proposalId }) => {
  const id = String(proposalId || "");
  const notFound = () => Object.assign(new Error("제안을 찾을 수 없습니다."), { status: 404 });
  if (!/^[a-f0-9]{32}$/.test(id)) throw notFound();
  const msg = await AlterMessage(academyId).findOne({
    role: "assistant",
    isDeleted: false,
    "scheduleProposal.id": id,
  });
  if (!msg) throw notFound();
  try {
    await getOwnedConversation({ academyId, userId, conversationId: msg.conversation });
  } catch {
    throw notFound();
  }
  return { message: msg, proposal: { ...msg.scheduleProposal } };
};

/** 대기 중인 제안만 저장함·취소함으로 바꾼다. 이미 처리했으면 바꾸지 않고 false. */
export const setScheduleProposalStatus = async ({ academyId, userId, proposalId, status }) => {
  if (!["saved", "dismissed"].includes(status)) {
    throw Object.assign(new Error("알 수 없는 상태입니다."), { status: 400 });
  }
  const { message } = await findScheduleProposal({ academyId, userId, proposalId });
  const result = await AlterMessage(academyId).updateOne(
    { _id: message._id, "scheduleProposal.id": String(proposalId), "scheduleProposal.status": "pending" },
    { $set: { "scheduleProposal.status": status } }
  );
  return result.modifiedCount === 1;
};

/**
 * 유저 메시지 + AI 응답을 저장하고 세션 메타를 갱신.
 * 학기가 바뀌어도 같은 대화를 이어가며, season/school 메타만 현재 값으로 갱신한다.
 * activate가 false면 활성 대화 표시를 바꾸지 않는다(사용자가 보지 않는 무인 실행).
 * `setup`(정리된 설정 카드 요약)은 userMessage가 있을 때 user 메시지에만 저장한다.
 */
export const appendAlterTurn = async ({
  academyId,
  userId,
  seasonId,
  conversationId,
  userMessage,
  assistantMessage, contentI18n,
  skill = "chat",
  pageType,
  contextLabel,
  syllabusId,
  tokenUsage, altTokens,
  review,
  draft,
  confirmation, aiTask,
  customSkill,
  schoolContext, outcome, nextAsk,
  scheduleProposal,
  ask,
  links, thinking, thinkingItems,
  attachments,
  assistantAttachments,
  setup = null,
  markWorking = false,
  activate = true,
}) => {
  const season = await resolveSeasonSchool(academyId, seasonId);
  if (!seasonId || !season) {
    const err = new Error(FIELD_REQUIRED("season"));
    err.status = 400;
    throw err;
  }
  const schoolId = season.school;

  let conversation = null;
  if (conversationId) {
    conversation = await getOwnedConversation({
      academyId,
      userId,
      conversationId,
    });
    // 학기 전환 후에도 이어서 사용 — 최근 학기/학교 메타만 갱신
    conversation.season = season._id;
    if (schoolId) conversation.school = schoolId;
    // 한 대화에서 여러 Skill 허용 — lastSkill은 최근 실행 스킬 메타로만 갱신
  } else {
    conversation = await AlterConversation(academyId).create({
      user: userId,
      school: schoolId,
      season: season._id,
      // 제목은 첫 요청으로 짓는다. 화면 이름은 contextLabel에 따로 둔다(#707: 같은 화면 대화가 모두 같은 제목).
      title: String(userMessage || "").trim() ? titleFromMessage(userMessage) : titleFromContext(contextLabel, ""),
      pageType: normalizePageType(pageType),
      contextLabel: contextLabel || "",
      syllabusId: syllabusId ? String(syllabusId) : "",
      lastSkill: skill,
      lastMessageAt: new Date(),
      status: markWorking ? "working" : "idle",
      ...(markWorking ? { workingAt: new Date() } : {}),
    });
  }

  const Message = AlterMessage(academyId);
  const created = [];
  let reused = null;

  if (userMessage != null) {
    // setup: 정리된 설정 요약만 (호출 전 normalizeAlterSetup). assistant 메시지에는 넣지 않음
    const fields = { skill, attachments: normalizeStoredAttachments(attachments), setup: setup || null };
    const said = { conversation: conversation._id, content: String(userMessage || "") };
    reused = conversationId ? await reuseUnansweredAsk(Message, { ...said, fields }) : null;
    created.push(reused || (await Message.create({ ...said, role: "user", ...fields })).toObject());
  }

  if (assistantMessage != null) {
    const aiDoc = await Message.create({
      conversation: conversation._id,
      role: "assistant",
      content: String(assistantMessage || ""), ...(cleanSayList(contentI18n) ? { contentI18n: cleanSayList(contentI18n) } : {}),
      skill,
      review: review || null,
      draft: draft || null,
      confirmation: confirmation || null, ...(aiTask ? { aiTask } : {}),
      customSkill: normalizeCustomSkillLabel(customSkill),
      ...(schoolContext === true ? { schoolContext: true } : {}), ...(nextAsk ? { nextAsk: String(nextAsk) } : {}), ...(outcome?.state ? { outcome: { state: outcome.state, ...(outcome.card ? { card: String(outcome.card).slice(0, 80) } : {}) } } : {}),
      scheduleProposal: normalizeScheduleProposal(scheduleProposal),
      ask: normalizeAskCard(ask),
      links: normalizeAlterGuideLinks(links), ...thinkingField(thinking, thinkingItems),
      attachments: normalizeStoredAttachments(assistantAttachments),
      tokenUsage: tokenUsage || undefined, ...(Number.isFinite(altTokens) ? { altTokens } : {}),
    });
    created.push(aiDoc.toObject());
  }

  conversation.lastMessageAt = new Date();
  // 목록 구분용: 사용자 요청 요약을 우선 (완료 턴의 assistant로 덮어쓰지 않음)
  if (userMessage != null && String(userMessage).trim()) {
    conversation.lastMessagePreview = previewOf(userMessage);
  } else if (
    !conversation.lastMessagePreview &&
    assistantMessage != null
  ) {
    conversation.lastMessagePreview = previewOf(assistantMessage);
  }
  // 최근 실행 Skill (목록 표시용) — 한 대화에서 스킬 전환 가능
  conversation.lastSkill = skill || conversation.lastSkill || "chat";
  conversation.messageCount = (conversation.messageCount || 0) + created.length - (reused ? 1 : 0);
  conversation.status = markWorking ? "working" : "idle";
  if (markWorking) conversation.workingAt = new Date();
  if (pageType) conversation.pageType = normalizePageType(pageType);
  // 화면을 옮겨도 제목은 그대로 둔다. 화면 이름만 contextLabel로 바꾼다(#707).
  if (contextLabel != null) conversation.contextLabel = contextLabel;
  if (
    !conversation.titleCustom &&
    (!conversation.title || conversation.title === "새 대화") &&
    userMessage
  ) {
    conversation.title = titleFromMessage(userMessage);
  }
  if (syllabusId != null) conversation.syllabusId = String(syllabusId || "");
  if (activate) {
    await clearActiveConversations(academyId, userId, schoolId, conversation._id);
    conversation.active = true;
    conversation.lastOpenedAt = new Date();
  }
  await conversation.save();

  return {
    conversation: {
      ...conversation.toObject(),
      seasonLabel: seasonLabelOf(season),
    },
    messages: created,
  };
};

/**
 * 채팅 턴 저장. 화면이 들고 있던 대화가 그 사이 지워졌거나(다른 탭) 내 것이 아니면
 * 새 대화로 남긴다. 그러지 않으면 답은 나가는데 기록이 사라진다.
 */
export const appendAlterTurnOrStartNew = async (args, append = appendAlterTurn) => {
  try {
    return await append(args);
  } catch (err) {
    if (!args?.conversationId || err?.status !== 404) throw err;
    return append({ ...args, conversationId: null });
  }
};

/**
 * Write a confirmation outcome back onto the assistant message that holds the card.
 * Cancelled and consumed cards stay that way after a refresh.
 */
export const syncAlterConfirmationMessage = async ({
  academyId,
  userId,
  confirmationId,
  status,
  content,
  contentI18n,
  draft,
  review,
  confirmation,
  attachments,
  links,
  saveCheck,
  refresh,
  replaced,
}) => {
  if (!confirmationId) return null;
  const Message = AlterMessage(academyId);
  const msg = await Message.findOne({
    role: "assistant",
    isDeleted: false,
    "confirmation.id": String(confirmationId),
  });
  if (!msg) return null;
  await getOwnedConversation({
    academyId,
    userId,
    conversationId: msg.conversation,
  });
  if (content != null) {
    msg.content = String(content);
    // 카드 결과로 바꾼 글의 종류와 값(다른 언어 화면용). 글이 비면 본문은 앞의 답 그대로라 싣지 않는다.
    msg.contentI18n = (String(content) && cleanSayList(contentI18n)) || undefined;
    if (typeof msg.markModified === "function") msg.markModified("contentI18n");
  }
  if (draft !== undefined) {
    msg.draft = draft;
    if (typeof msg.markModified === "function") msg.markModified("draft");
  }
  if (review !== undefined) {
    msg.review = review;
    if (typeof msg.markModified === "function") msg.markModified("review");
  }
  if (confirmation !== undefined) {
    msg.confirmation = confirmation;
  } else if (status && msg.confirmation) {
    const current =
      typeof msg.confirmation.toObject === "function"
        ? msg.confirmation.toObject()
        : { ...msg.confirmation };
    // saveCheck: 저장 뒤 다시 읽은 결과(#879). 다시 열어도 "확인 안 됨"과 다시 확인 버튼이 남는다.
    // refresh: 저장 뒤 화면이 다시 읽을 범위. 응답이 끊겨 대화 기록으로 결과를 확인한 화면도 목록을 새로 읽게 남긴다.
    msg.confirmation = { ...current, status, ...(saveCheck ? { saveCheck } : {}), ...(refresh ? { refresh: String(refresh) } : {}), ...(replaced ? { replaced: true } : {}) };
  }
  if (typeof msg.markModified === "function") msg.markModified("confirmation");
  if (attachments) {
    msg.attachments = normalizeStoredAttachments(attachments);
  }
  // 확인 카드로 저장한 것(예: 만든 활동)을 여는 바로가기. 다시 열어도 같은 링크가 보이게 둔다.
  if (Array.isArray(links) && links.length) {
    msg.links = links;
    if (typeof msg.markModified === "function") msg.markModified("links");
  }
  await msg.save();
  return typeof msg.toObject === "function" ? msg.toObject() : msg;
};

/** 고친 카드가 대신한 앞 확인 카드의 메시지를 닫는다(alter/tools/lib/openCardRevise.js). 실패해도 턴은 그대로다: 카드 기록은 이미 닫혔다. */
export const closeReplacedCard = ({ academyId, userId, confirmationId }) =>
  syncAlterConfirmationMessage({ academyId, userId, confirmationId, status: "cancelled", replaced: true }).catch((err) =>
    logger.warn(`alter replaced card: ${String(err?.message || err).slice(0, 120)}`)
  );
