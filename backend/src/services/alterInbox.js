/**
 * Alter 요청함 저장소와 상태(#2179 후속). 요청 글의 계약은 alter/inbox/contract.js, 결과를 카드로 놓는 일은
 * services/alterInboxResults.js, 에이전트 깨우기는 services/alterInboxWake.js다.
 *
 * 상태 바꾸기는 모두 조건부 갱신 한 번이다(이전 상태가 그대로일 때만). 두 에이전트가 같은 요청을 동시에 가져가지 못한다.
 * 요청함이 바뀔 때마다 사람의 설정 version을 1 올린다. 주기적으로 읽어 비교하는 에이전트(피클)가 변화를 싸게 안다.
 */
import crypto from "crypto";
import { AlterError } from "../alter/core/errors.js";
import {
  INBOX_KINDS,
  KEEP_DONE_MS,
  LEASE_MS,
  MAX_CHECK_FAILURES,
  MAX_TAKES,
  OPEN_STATUSES,
  workGuide,
} from "../alter/inbox/contract.js";
import { Academy, AlterInboxRequest, AlterInboxSetting } from "../models/index.js";
import { pagePathOf } from "./alterInboxToken.js";

const notFound = () => new AlterError("NOT_FOUND", 404, "요청을 찾을 수 없습니다.");

/** 학원이 요청함을 켰는가(MCP도 켜져 있어야 한다). */
export const academyInboxOn = (academy) =>
  academy?.alterInboxEnabled === true && academy?.alterMcpEnabled === true && academy?.isActivated !== false;

export const readInboxSetting = async (academyId, userId) =>
  AlterInboxSetting(academyId).findOne({ user: userId }).lean();

/**
 * 이 사람에게 요청함이 열려 있는가: 학원 스위치 + 본인 설정. 학생은 열지 않는다(학생 개인 AI 연결은 열지 않기로 했다).
 * @returns {Promise<boolean>}
 */
export const inboxOpenFor = async (academyId, user, { academy, setting, student = false } = {}) => {
  if (!user?._id || student) return false;
  const row = academy || (await Academy.findOne({ academyId }).select("alterInboxEnabled alterMcpEnabled isActivated").lean());
  if (!academyInboxOn(row)) return false;
  const mine = setting === undefined ? await readInboxSetting(academyId, user._id) : setting;
  return mine?.enabled === true;
};

/** 요청함 version을 1 올린다(설정이 없으면 만든다). */
export const bumpInbox = async (academyId, userId) => {
  const doc = await AlterInboxSetting(academyId).findOneAndUpdate(
    { user: userId },
    { $inc: { version: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return Number(doc?.version || 0);
};

const newRequestId = () => `req_${crypto.randomBytes(12).toString("hex")}`;

/** 밖(MCP·화면)에 보이는 요청 한 줄. 본문은 take_request에서만 준다. */
export const publicRow = (doc) => ({
  id: doc.requestId,
  kind: doc.kind,
  kindLabel: INBOX_KINDS[doc.kind]?.label || "",
  title: doc.title || "",
  status: doc.status,
  createdAt: doc.createdAt,
  ...(doc.claim?.clientName && doc.status !== "waiting" ? { takenBy: doc.claim.clientName } : {}),
  ...(doc.reason ? { reason: doc.reason } : {}),
});

/**
 * 요청을 만든다. built는 contract.buildInboxRequest의 결과(교사가 미리보기에서 본 것)여야 한다.
 */
export const createInboxRequest = async (academyId, { user, season, school, conversationId, built, page = {} }) => {
  if (!built?.kind || built.error) throw new AlterError("INVALID_INPUT", 400, built?.reason || "맡길 수 없는 요청입니다.");
  const doc = await AlterInboxRequest(academyId).create({
    requestId: newRequestId(),
    user: user._id,
    school: school || undefined,
    season: String(season),
    conversationId: String(conversationId || ""),
    kind: built.kind,
    target: built.target || {},
    title: built.title,
    brief: built.brief,
    fingerprint: built.fingerprint,
    // 요청 한 건 페이지의 비밀(services/alterInboxPage.js newPageToken): 감싼 원문과 해시.
    ...(page.pageTokenHash ? { pageToken: page.pageToken, pageTokenHash: page.pageTokenHash } : {}),
    status: "waiting",
  });
  const version = await bumpInbox(academyId, user._id);
  return { doc: doc.toObject(), version };
};

/** 임대가 끝난 가져감을 대기로 돌린다(따로 도는 작업 없이 읽을 때 정리한다). 너무 여러 번이면 실패. */
const releaseExpired = async (academyId, userId, now) => {
  const Model = AlterInboxRequest(academyId);
  const stale = await Model.find({ user: userId, status: "taken", "claim.leaseUntil": { $lt: now } }).lean();
  let changed = 0;
  for (const row of stale) {
    const tooMany = Number(row.attempts || 0) >= MAX_TAKES;
    const res = await Model.updateOne(
      { _id: row._id, status: "taken", "claim.leaseUntil": row.claim?.leaseUntil },
      tooMany
        ? { $set: { status: "failed", reason: "에이전트가 가져간 뒤 돌려주지 않았습니다.", expiresAt: new Date(now.getTime() + KEEP_DONE_MS) } }
        : { $set: { status: "waiting", "claim.leaseUntil": null } }
    );
    changed += res.modifiedCount || 0;
  }
  if (changed) await bumpInbox(academyId, userId);
};

/** 내 요청함: version과 요청(최근 것 먼저). withPage면 선생님 화면용으로 요청 페이지 경로를 붙인다(MCP에는 주지 않는다). */
export const listInbox = async (academyId, user, { seasonId, now = new Date(), includeDone = false, withPage = false } = {}) => {
  await releaseExpired(academyId, user._id, now);
  const filter = { user: user._id, ...(seasonId ? { season: String(seasonId) } : {}) };
  if (!includeDone) filter.status = { $in: OPEN_STATUSES };
  const rows = await AlterInboxRequest(academyId).find(filter).sort({ createdAt: -1 }).limit(50).lean();
  const setting = await readInboxSetting(academyId, user._id);
  return {
    version: Number(setting?.version || 0),
    requests: rows.map((row) => (withPage ? { ...publicRow(row), pagePath: pagePathOf(row) } : publicRow(row))),
  };
};

const ownRequest = async (academyId, user, requestId, seasonId) => {
  const doc = await AlterInboxRequest(academyId)
    .findOne({ requestId: String(requestId || ""), user: user._id, ...(seasonId ? { season: String(seasonId) } : {}) })
    .lean();
  if (!doc) throw notFound();
  return doc;
};

/**
 * 요청 하나를 가져간다. 대기 중이거나, 이 토큰이 이미 가져갔거나(임대 연장), 임대가 끝난 것만.
 * @returns {Promise<{ request: object, guide: string, leaseUntil: Date }>}
 */
export const takeInboxRequest = async (academyId, user, { requestId, seasonId, tokenId, clientName, now = new Date() }) => {
  const doc = await ownRequest(academyId, user, requestId, seasonId);
  const mine = doc.status === "taken" && doc.claim?.tokenId === tokenId;
  const expired = doc.status === "taken" && doc.claim?.leaseUntil && new Date(doc.claim.leaseUntil) < now;
  if (doc.status !== "waiting" && !mine && !expired) {
    const why = doc.status === "taken" ? "다른 에이전트가 이미 가져갔습니다." : `이미 끝난 요청입니다(${doc.status}).`;
    throw new AlterError("CONFLICT", 409, why);
  }
  const leaseUntil = new Date(now.getTime() + LEASE_MS);
  const res = await AlterInboxRequest(academyId).updateOne(
    { _id: doc._id, status: doc.status, "claim.tokenId": doc.claim?.tokenId || "" },
    {
      $set: { status: "taken", claim: { tokenId, clientName: String(clientName || "AI 앱").slice(0, 80), takenAt: mine ? doc.claim.takenAt : now, leaseUntil } },
      ...(mine ? {} : { $inc: { attempts: 1 } }),
    }
  );
  if (!res.modifiedCount) throw new AlterError("CONFLICT", 409, "다른 에이전트가 이미 가져갔습니다.");
  if (!mine) await bumpInbox(academyId, user._id);
  return {
    request: { id: doc.requestId, kind: doc.kind, title: doc.title, brief: doc.brief, target: doc.target || {} },
    guide: workGuide(doc.kind),
    leaseUntil,
  };
};

/**
 * 결과를 돌려받는다. place(doc, payload)가 검사하고 원래 대화에 카드를 놓는다({ ok, summary, path } 또는 { error }).
 * 같은 idempotencyKey로 다시 오면 처음 결과를 그대로 준다.
 */
export const submitInboxResult = async (academyId, user, { requestId, seasonId, tokenId, clientName, idempotencyKey, payload, now = new Date() }, place) => {
  const key = String(idempotencyKey || "").slice(0, 120);
  if (!key) throw new AlterError("INVALID_INPUT", 400, "idempotency_key가 필요합니다.");
  const doc = await ownRequest(academyId, user, requestId, seasonId);
  if (doc.status === "returned") {
    if (doc.result?.idempotencyKey === key) return { duplicate: true, summary: doc.result.summary, cardId: doc.result.cardId };
    throw new AlterError("CONFLICT", 409, "이 요청은 이미 결과를 받았습니다.");
  }
  if (doc.status !== "taken" || doc.claim?.tokenId !== tokenId) {
    throw new AlterError("CONFLICT", 409, "이 요청을 가져간 에이전트만 결과를 돌려줄 수 있습니다. 먼저 take_request로 가져가세요.");
  }
  const placed = await place(doc, payload);
  if (placed?.error) {
    const failures = Number(doc.checkFailures || 0) + 1;
    const fail = failures >= MAX_CHECK_FAILURES;
    await AlterInboxRequest(academyId).updateOne(
      { _id: doc._id, status: "taken" },
      fail
        ? { $set: { status: "failed", reason: `돌려준 결과가 검사에 ${failures}번 걸렸습니다: ${String(placed.error).slice(0, 200)}`, expiresAt: new Date(now.getTime() + KEEP_DONE_MS) }, $inc: { checkFailures: 1 } }
        : { $inc: { checkFailures: 1 } }
    );
    if (fail) await bumpInbox(academyId, user._id);
    return { error: placed.error, failed: fail, triesLeft: Math.max(0, MAX_CHECK_FAILURES - failures) };
  }
  const res = await AlterInboxRequest(academyId).updateOne(
    { _id: doc._id, status: "taken", "claim.tokenId": tokenId },
    {
      $set: {
        status: "returned",
        result: { submittedAt: now, clientName: String(clientName || doc.claim?.clientName || ""), idempotencyKey: key, cardId: String(placed.cardId || ""), summary: String(placed.summary || "").slice(0, 400) },
        expiresAt: new Date(now.getTime() + KEEP_DONE_MS),
      },
    }
  );
  if (!res.modifiedCount) throw new AlterError("CONFLICT", 409, "요청 상태가 바뀌어 결과를 받지 못했습니다.");
  await bumpInbox(academyId, user._id);
  return { summary: placed.summary, path: placed.path, cardId: placed.cardId };
};

/** 에이전트가 쓸 수 없다고 알린다. 요청은 실패로 끝나고 Alter가 직접 쓸지 묻는다. */
export const releaseInboxRequest = async (academyId, user, { requestId, seasonId, tokenId, reason, now = new Date() }) => {
  const doc = await ownRequest(academyId, user, requestId, seasonId);
  if (!(doc.status === "waiting" || (doc.status === "taken" && doc.claim?.tokenId === tokenId))) {
    throw new AlterError("CONFLICT", 409, "이 요청을 돌려놓을 수 없습니다.");
  }
  const why = String(reason || "").replace(/\s+/g, " ").trim().slice(0, 200) || "까닭을 적지 않았습니다.";
  await AlterInboxRequest(academyId).updateOne(
    { _id: doc._id, status: doc.status },
    { $set: { status: "failed", reason: `에이전트가 쓰지 못했습니다: ${why}`, expiresAt: new Date(now.getTime() + KEEP_DONE_MS) } }
  );
  await bumpInbox(academyId, user._id);
  return { doc: { ...doc, status: "failed", reason: why } };
};

/** 교사가 요청을 거둔다. 늦게 온 결과는 받지 않는다. */
export const cancelInboxRequest = async (academyId, user, requestId, now = new Date()) => {
  const doc = await ownRequest(academyId, user, requestId);
  if (!OPEN_STATUSES.includes(doc.status)) throw new AlterError("CONFLICT", 409, "이미 끝난 요청입니다.");
  await AlterInboxRequest(academyId).updateOne(
    { _id: doc._id, status: doc.status },
    { $set: { status: "cancelled", reason: "선생님이 거뒀습니다.", expiresAt: new Date(now.getTime() + KEEP_DONE_MS) } }
  );
  await bumpInbox(academyId, user._id);
  return publicRow({ ...doc, status: "cancelled", reason: "선생님이 거뒀습니다." });
};

/** 깨우기 결과를 요청과 설정에 남긴다(본문 없음). */
export const noteWake = async (academyId, userId, requestId, status, now = new Date()) => {
  await AlterInboxRequest(academyId).updateOne({ requestId }, { $push: { wakes: { $each: [{ at: now, status }], $slice: -5 } } });
  await AlterInboxSetting(academyId).updateOne({ user: userId }, { $set: { lastWake: { at: now, status } } });
};
