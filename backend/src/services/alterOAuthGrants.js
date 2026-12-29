/**
 * 외부 AI 앱 연결(MCP OAuth)의 저장: 인가 코드 → 접근·리프레시 토큰, 바꾸기, 끊기, 목록.
 *
 * - 연결 하나 = AlterOAuthGrant 문서 하나(학원 DB). 원문 코드·토큰은 두지 않고 해시만.
 * - 코드는 한 번만. 두 번 쓰이면 그 연결을 끊는다. 리프레시 토큰은 쓸 때마다 바뀌고,
 *   바뀐 뒤 1분이 지나 옛 토큰이 다시 오면 도난으로 보고 끊는다.
 * - 권한은 여기서 다 보지 않는다. 만들 때 resolveMcpAccess로 보고, MCP 요청마다 다시 본다.
 * - 비활성 계정에는 토큰을 새로 주지도, 쓰게 하지도 않는다(accountAccess.js). 연결을 끊은 것으로 적지는 않는다.
 */
import { AlterError } from "../alter/core/errors.js";
import { resolveMcpAccess } from "../alter/policy/access.js";
import { AlterOAuthGrant } from "../models/index.js";
import { findActiveAccount } from "./accountAccess.js";
import { knownAcademy } from "./alterAccessTokens.js";
import { OAuthError, clientKey } from "./alterOAuthClients.js";
import {
  OAUTH_LIMITS,
  canonicalResource,
  hashSecret,
  mcpResource,
  newSecretToken,
  parseSecretToken,
  redirectHost,
  verifyPkce,
} from "./alterOAuthCore.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const REUSE_GRACE_MS = 60 * 1000;
const TOUCH_MS = 5 * 60 * 1000;
const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

const later = (now, ms) => new Date(now.getTime() + ms);
const earlier = (a, b) => (a < b ? a : b);
const invalidGrant = (text = "코드나 토큰이 맞지 않거나 끝났습니다.") => new OAuthError("invalid_grant", text);

const liveFilter = (now) => ({ revokedAt: null, expiresAt: { $gt: now } });

const assertGrantOwnerActive = async (academyId, grant) => {
  if (!(await findActiveAccount(academyId, grant.user))) throw invalidGrant();
};

const revoke = (Model, id, by, now) =>
  Model.updateOne({ _id: id, revokedAt: null }, { $set: { revokedAt: now, revokedBy: by } });

const publicView = (doc, now = new Date()) => ({
  _id: String(doc._id),
  name: doc.clientName || "",
  host: redirectHost(doc.redirectUri),
  season: String(doc.season),
  createdAt: doc.createdAt,
  expiresAt: doc.expiresAt,
  lastUsedAt: doc.lastUsedAt || null,
  revokedAt: doc.revokedAt || null,
  active: !doc.revokedAt && new Date(doc.expiresAt) > now && (!doc.refreshExpiresAt || new Date(doc.refreshExpiresAt) > now),
});

/** 새 접근·리프레시 토큰. 둘 다 연결의 끝(expiresAt)을 넘지 않는다. */
const freshTokens = (academyId, grant, now) => {
  const access = newSecretToken("access", academyId);
  const refresh = newSecretToken("refresh", academyId);
  const end = new Date(grant.expiresAt);
  const accessExpiresAt = earlier(later(now, OAUTH_LIMITS.accessSec * 1000), end);
  return {
    response: {
      access_token: access,
      token_type: "Bearer",
      expires_in: Math.max(1, Math.floor((accessExpiresAt - now) / 1000)),
      refresh_token: refresh,
      scope: grant.scope,
    },
    set: {
      accessHash: hashSecret(access),
      accessExpiresAt,
      refreshHash: hashSecret(refresh),
      refreshExpiresAt: earlier(later(now, OAUTH_LIMITS.refreshDays * DAY_MS), end),
      purgeAt: later(end, 30 * DAY_MS),
    },
  };
};

/**
 * 동의한 뒤 인가 코드를 만든다. request는 서명을 확인한 동의 요청(alterOAuthRequests.readConsentRequest).
 * 학원 MCP 스위치·역할·학기는 resolveMcpAccess가 본다.
 * 같은 앱(이름·돌아갈 주소)을 다시 연결하면 앞 연결을 끊고 바꾼다.
 */
export const issueAuthorizationCode = async ({ academyId, user, seasonId, request, now = new Date(), deps = {} }) => {
  const access = await (deps.resolveAccess || resolveMcpAccess)(academyId, user, seasonId);
  const Model = AlterOAuthGrant(academyId);
  await Model.updateMany(
    { user: user._id, clientName: request.clientName, redirectUri: request.redirectUri, ...liveFilter(now) },
    { $set: { revokedAt: now, revokedBy: "replaced" } }
  );
  const live = await Model.countDocuments({ user: user._id, refreshHash: { $ne: null }, ...liveFilter(now) });
  if (live >= OAUTH_LIMITS.perUser) {
    throw new AlterError(
      "LIMIT_REACHED",
      409,
      `연결된 앱은 한 사람당 ${OAUTH_LIMITS.perUser}개까지입니다. 설정 「AI 앱 연결」에서 쓰지 않는 앱을 끊어 주세요.`
    );
  }
  const code = newSecretToken("code", academyId);
  const doc = await Model.create({
    user: user._id,
    season: access.season._id,
    clientKey: request.clientKey,
    clientName: request.clientName,
    redirectUri: request.redirectUri,
    scope: request.scope,
    resource: request.resource,
    codeHash: hashSecret(code),
    codeChallenge: request.codeChallenge,
    codeExpiresAt: later(now, OAUTH_LIMITS.codeSec * 1000),
    expiresAt: later(now, OAUTH_LIMITS.grantDays * DAY_MS),
    purgeAt: later(now, DAY_MS),
  });
  return { code, grantId: String(doc._id), access };
};

/** authorization_code 교환. 코드는 먼저 "썼다"로 바꾼 뒤 검사한다(동시에 두 번 써도 한 번만 통과). */
export const exchangeAuthorizationCode = async ({ code, client, redirectUri, codeVerifier, resource, now = new Date() }) => {
  const parsed = parseSecretToken("code", code);
  if (!parsed || !knownAcademy(parsed.academyId)) throw invalidGrant();
  const Model = AlterOAuthGrant(parsed.academyId);
  const codeHash = hashSecret(parsed.token);
  const doc = await Model.findOneAndUpdate({ codeHash, codeUsedAt: null }, { $set: { codeUsedAt: now } }).lean();
  if (!doc) {
    const used = await Model.findOne({ codeHash }).select("_id codeUsedAt").lean();
    if (used?.codeUsedAt) await revoke(Model, used._id, "replay", now);
    throw invalidGrant();
  }
  const wanted = resource ? canonicalResource(resource) : doc.resource;
  const ok =
    !doc.revokedAt &&
    new Date(doc.codeExpiresAt) > now &&
    new Date(doc.expiresAt) > now &&
    doc.clientKey === clientKey(client.clientId) &&
    doc.redirectUri === String(redirectUri || "") &&
    verifyPkce(codeVerifier, doc.codeChallenge) &&
    wanted === doc.resource;
  if (!ok) {
    await revoke(Model, doc._id, "invalid", now);
    throw invalidGrant();
  }
  await assertGrantOwnerActive(parsed.academyId, doc);
  const tokens = freshTokens(parsed.academyId, doc, now);
  await Model.updateOne({ _id: doc._id }, { $set: { ...tokens.set, lastUsedAt: now } });
  return tokens.response;
};

/** refresh_token 교환. 쓸 때마다 둘 다 새로 준다. */
export const refreshAccessToken = async ({ refreshToken, client, resource, now = new Date() }) => {
  const parsed = parseSecretToken("refresh", refreshToken);
  if (!parsed || !knownAcademy(parsed.academyId)) throw invalidGrant();
  const Model = AlterOAuthGrant(parsed.academyId);
  const hash = hashSecret(parsed.token);
  const doc = await Model.findOne({ refreshHash: hash }).lean();
  if (!doc) {
    const prev = await Model.findOne({ prevRefreshHash: hash }).select("_id refreshedAt revokedAt").lean();
    // 바로 앞 토큰이 1분 넘어 다시 오면 훔친 토큰일 수 있다. 연결을 끊는다.
    if (prev && !prev.revokedAt && now - new Date(prev.refreshedAt || 0) > REUSE_GRACE_MS) {
      await revoke(Model, prev._id, "replay", now);
    }
    throw invalidGrant();
  }
  const wanted = resource ? canonicalResource(resource) : doc.resource;
  if (
    doc.revokedAt ||
    new Date(doc.refreshExpiresAt) <= now ||
    new Date(doc.expiresAt) <= now ||
    doc.clientKey !== clientKey(client.clientId) ||
    wanted !== doc.resource
  ) {
    throw invalidGrant();
  }
  await assertGrantOwnerActive(parsed.academyId, doc);
  const tokens = freshTokens(parsed.academyId, doc, now);
  const updated = await Model.findOneAndUpdate(
    { _id: doc._id, refreshHash: hash, revokedAt: null },
    { $set: { ...tokens.set, prevRefreshHash: hash, refreshedAt: now } }
  );
  if (!updated) throw invalidGrant();
  return tokens.response;
};

/**
 * MCP 요청의 Bearer(altsis_oat_…)로 사람과 학기를 찾는다. 이 서버 MCP 자원용 토큰만 받는다.
 * 권한은 부르는 쪽이 resolveMcpAccess로 매번 다시 본다.
 */
export const authenticateOAuthAccess = async (raw, { now = new Date(), env = process.env } = {}) => {
  const parsed = parseSecretToken("access", raw);
  if (!parsed || !knownAcademy(parsed.academyId)) return null;
  const { academyId } = parsed;
  const Model = AlterOAuthGrant(academyId);
  const doc = await Model.findOne({
    accessHash: hashSecret(parsed.token),
    accessExpiresAt: { $gt: now },
    ...liveFilter(now),
  }).lean();
  if (!doc || doc.resource !== canonicalResource(mcpResource(env))) return null;
  const user = await findActiveAccount(academyId, doc.user);
  if (!user) return null;
  if (!doc.lastUsedAt || now - new Date(doc.lastUsedAt) > TOUCH_MS) {
    await Model.updateOne({ _id: doc._id }, { $set: { lastUsedAt: now } });
  }
  return { academyId, user, seasonId: String(doc.season), tokenId: `oauth:${doc._id}`, name: doc.clientName, via: "oauth" };
};

/** RFC 7009 폐기. 앱이 자기 토큰(접근·리프레시)을 끊는다. 모르는 토큰도 성공으로 답한다. */
export const revokeByToken = async ({ token, client, now = new Date() }) => {
  const parsed = parseSecretToken("access", token) || parseSecretToken("refresh", token);
  if (!parsed || !knownAcademy(parsed.academyId)) return false;
  const Model = AlterOAuthGrant(parsed.academyId);
  const hash = hashSecret(parsed.token);
  const doc = await Model.findOne({ $or: [{ accessHash: hash }, { refreshHash: hash }] }).select("_id clientKey").lean();
  if (!doc || doc.clientKey !== clientKey(client.clientId)) return false;
  await revoke(Model, doc._id, "client", now);
  return true;
};

/** 설정 「AI 앱 연결」의 연결된 앱. 코드만 받고 교환하지 않은 줄은 빼고, 최근 50개. */
export const listOAuthApps = async ({ academyId, user, now = new Date() }) => {
  const rows = await AlterOAuthGrant(academyId)
    .find({ user: user._id, refreshHash: { $ne: null } })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return rows.map((row) => publicView(row, now));
};

/** 내 연결 하나를 끊는다. 접근·리프레시 토큰이 함께 죽는다. 남의 연결은 찾을 수 없다. */
export const disconnectOAuthApp = async ({ academyId, user, id, now = new Date() }) => {
  if (!OBJECT_ID_RE.test(String(id || ""))) throw new AlterError("NOT_FOUND", 404, "연결을 찾을 수 없습니다.");
  const Model = AlterOAuthGrant(academyId);
  const doc =
    (await Model.findOneAndUpdate(
      { _id: id, user: user._id, revokedAt: null },
      { $set: { revokedAt: now, revokedBy: "user" } },
      { new: true }
    )) || (await Model.findOne({ _id: id, user: user._id }));
  if (!doc) throw new AlterError("NOT_FOUND", 404, "연결을 찾을 수 없습니다.");
  return publicView(doc.toObject(), now);
};

/** 이 사람의 연결을 모두 끊는다(비밀번호를 바꿨을 때). 아직 교환하지 않은 코드도 함께 죽는다. */
export const disconnectAllOAuthApps = ({ academyId, user, now = new Date() }) =>
  AlterOAuthGrant(academyId).updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: now, revokedBy: "password" } });
