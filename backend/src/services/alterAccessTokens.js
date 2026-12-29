/**
 * 외부 AI 클라이언트(MCP)용 개인 접근 토큰.
 *
 * - 원문은 만들 때 한 번만 돌려준다. DB에는 sha256 해시와 앞 몇 글자만 둔다.
 * - 토큰은 만든 사람과 학기에 묶인다. 쓸 때마다 채팅과 같은 접근 검사를 다시 한다.
 * - 90일 뒤 만료된다. 사람마다 살아 있는 토큰은 5개까지. 언제든 끌 수 있다.
 */
import crypto from "crypto";
import { AlterError } from "../alter/core/errors.js";
import { maskSensitiveText } from "../alter/core/safety.js";
import { resolveMcpAccess } from "../alter/policy/access.js";
import { conn } from "../_database/mongodb/index.js";
import { AlterAccessToken } from "../models/index.js";
import { findActiveAccount } from "./accountAccess.js";

export const ACCESS_TOKEN_PREFIX = "altsis_mcp_";
export const ACCESS_TOKEN_LIMITS = Object.freeze({ perUser: 5, name: 40, days: 90 });
const ACADEMY_RE = /^[a-zA-Z0-9]{2,20}$/;
const SECRET_RE = /^[a-f0-9]{64}$/;
const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
const TOUCH_MS = 5 * 60 * 1000;

const hashToken = (raw) => crypto.createHash("sha256").update(raw, "utf8").digest("hex");

/** "altsis_mcp_<학원>.<64자리 hex>"를 나눈다. 모양이 다르면 null. */
export const parseAccessToken = (raw) => {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text.startsWith(ACCESS_TOKEN_PREFIX)) return null;
  const rest = text.slice(ACCESS_TOKEN_PREFIX.length);
  const dot = rest.indexOf(".");
  if (dot < 0) return null;
  const academyId = rest.slice(0, dot);
  const secret = rest.slice(dot + 1);
  if (!ACADEMY_RE.test(academyId) || !SECRET_RE.test(secret)) return null;
  return { academyId, token: text };
};

const publicView = (doc, now = new Date()) => ({
  _id: String(doc._id),
  name: doc.name || "",
  hint: doc.hint || "",
  season: String(doc.season),
  createdAt: doc.createdAt,
  expiresAt: doc.expiresAt,
  lastUsedAt: doc.lastUsedAt || null,
  revokedAt: doc.revokedAt || null,
  active: !doc.revokedAt && new Date(doc.expiresAt) > now,
});

const cleanName = (value) => {
  const text = maskSensitiveText(String(value || "").normalize("NFC").replace(/\s+/g, " ").trim()).text;
  return text.slice(0, ACCESS_TOKEN_LIMITS.name) || "MCP 연결";
};

const activeFilter = (userId, now) => ({ user: userId, revokedAt: null, expiresAt: { $gt: now } });

export const listAccessTokens = async ({ academyId, user, now = new Date() }) => {
  const rows = await AlterAccessToken(academyId)
    .find({ user: user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return rows.map((row) => publicView(row, now));
};

/** 이 학기에 MCP를 쓸 수 있는 사람만 만든다. 원문 토큰은 이 응답에만 있다. */
export const createAccessToken = async ({ academyId, user, seasonId, name, now = new Date(), deps = {} }) => {
  const access = await (deps.resolveAccess || resolveMcpAccess)(academyId, user, seasonId);
  const Model = AlterAccessToken(academyId);
  const full = () => new AlterError("LIMIT_REACHED", 409, `토큰은 한 사람당 ${ACCESS_TOKEN_LIMITS.perUser}개까지 켜 둘 수 있습니다.`);
  if ((await Model.countDocuments(activeFilter(user._id, now))) >= ACCESS_TOKEN_LIMITS.perUser) throw full();
  const token = `${ACCESS_TOKEN_PREFIX}${academyId}.${crypto.randomBytes(32).toString("hex")}`;
  const doc = await Model.create({
    user: user._id,
    season: access.season._id,
    name: cleanName(name),
    tokenHash: hashToken(token),
    hint: token.slice(-4),
    expiresAt: new Date(now.getTime() + ACCESS_TOKEN_LIMITS.days * 24 * 60 * 60 * 1000),
  });
  // 동시에 만든 경우를 막는다: 넣은 뒤 다시 세어 넘으면 방금 것을 끈다.
  if ((await Model.countDocuments(activeFilter(user._id, now))) > ACCESS_TOKEN_LIMITS.perUser) {
    await Model.updateOne({ _id: doc._id }, { $set: { revokedAt: now } });
    throw full();
  }
  return { token, item: publicView(doc.toObject(), now) };
};

export const revokeAccessToken = async ({ academyId, user, id, now = new Date() }) => {
  if (!OBJECT_ID_RE.test(String(id || ""))) throw new AlterError("NOT_FOUND", 404, "토큰을 찾을 수 없습니다.");
  const Model = AlterAccessToken(academyId);
  // 이미 끈 토큰을 다시 끊어도 처음 끈 시각을 그대로 둔다.
  const doc =
    (await Model.findOneAndUpdate(
      { _id: id, user: user._id, revokedAt: null },
      { $set: { revokedAt: now } },
      { new: true }
    )) || (await Model.findOne({ _id: id, user: user._id }));
  if (!doc) throw new AlterError("NOT_FOUND", 404, "토큰을 찾을 수 없습니다.");
  return publicView(doc.toObject(), now);
};

/** 이 사람의 토큰을 모두 끈다(비밀번호를 바꿨을 때). */
export const revokeAllAccessTokens = ({ academyId, user, now = new Date() }) =>
  AlterAccessToken(academyId).updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: now } });

/**
 * Bearer 토큰으로 사람과 학기를 찾는다. 없거나 끈·만료된 토큰, 지웠거나 비활성인 계정은 null.
 * 권한은 여기서 보지 않는다. 부르는 쪽이 resolveMcpAccess로 매번 다시 본다.
 */
/** 연결된 학원 DB만(객체 기본 속성 이름과 루트 DB는 학원이 아니다). */
export const knownAcademy = (id) => id !== "root" && Object.prototype.hasOwnProperty.call(conn, id);

export const authenticateAccessToken = async (raw, { now = new Date() } = {}) => {
  const parsed = parseAccessToken(raw);
  if (!parsed || !knownAcademy(parsed.academyId)) return null;
  const { academyId } = parsed;
  const doc = await AlterAccessToken(academyId)
    .findOne({ tokenHash: hashToken(parsed.token), revokedAt: null, expiresAt: { $gt: now } })
    .lean();
  if (!doc) return null;
  const user = await findActiveAccount(academyId, doc.user);
  if (!user) return null;
  if (!doc.lastUsedAt || now - new Date(doc.lastUsedAt) > TOUCH_MS) {
    await AlterAccessToken(academyId).updateOne({ _id: doc._id }, { $set: { lastUsedAt: now } });
  }
  return { academyId, user, seasonId: String(doc.season), tokenId: String(doc._id), name: doc.name };
};

