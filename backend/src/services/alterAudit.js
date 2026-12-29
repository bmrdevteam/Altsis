/**
 * Alter audit log. Collection, school-year purge, and the view API.
 * There is no export.
 */

import cron from "node-cron";
import { AlterError } from "../alter/core/errors.js";
import {
  AUDIT_VIEW,
  auditIsExpired,
  projectAudit,
  summarizeAudits,
  toAuditRecord,
} from "../alter/core/auditRetention.js";
import { logger } from "../log/logger.js";
import { Academy } from "../models/Academy.js";
import { AlterAuditLog } from "../models/AlterAuditLog.js";
import { User } from "../models/User.js";

/** 한 번에 학원마다 읽는 최대 기록 수(최신부터). 넘으면 truncated로 알린다. */
export const AUDIT_PAGE_LIMIT = 200;

const roleOf = (user) => {
  const auth = String(user?.auth || "");
  if (auth === "owner" || auth === "admin" || auth === "manager") return auth;
  return "member";
};

const inRange = (row, from, to, now) => {
  if (auditIsExpired(row, now)) return false;
  const at = new Date(row.createdAt).getTime();
  if (Number.isNaN(at)) return false;
  if (from && at < new Date(from).getTime()) return false;
  if (to && at > new Date(to).getTime()) return false;
  return true;
};

/** 날짜 쿼리. 비어 있으면 null, 읽을 수 없으면 400. */
const parseBound = (value, label) => {
  const text = String(value || "").trim();
  if (!text) return null;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    throw new AlterError("INVALID_INPUT", 400, `${label === "from" ? "시작" : "끝"} 날짜를 읽을 수 없습니다.`);
  }
  return date;
};

const connReady = (academyId) => {
  try {
    return Boolean(AlterAuditLog(academyId));
  } catch {
    return false;
  }
};

const mongoStore = {
  async insert(academyId, record) {
    if (!academyId || !connReady(academyId)) return record;
    await AlterAuditLog(academyId).create(record);
    return record;
  },
  async list(academyId, { from = null, to = null, limit = AUDIT_PAGE_LIMIT, traces = false, skipViews = false } = {}) {
    if (!academyId || !connReady(academyId)) return [];
    const createdAt = {};
    if (from) createdAt.$gte = from;
    if (to) createdAt.$lte = to;
    // 턴 기록은 턴마다 한 줄이라 따로 읽는다. 섞으면 최신 한도 안을 턴 기록이 채운다.
    // 열람 기록을 빼고 읽으면 한도(200건) 안을 열람 줄이 채워 읽을 때마다 총계가 1씩 흔들리지 않는다(#1924).
    const filter = { decision: traces ? "trace" : { $nin: skipViews ? ["trace", "view"] : ["trace"] } };
    if (Object.keys(createdAt).length) filter.createdAt = createdAt;
    return AlterAuditLog(academyId).find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  },
  /** 기간 안 판정별 실제 건수(한도 없음, 턴·열람 기록 제외). 목록은 최근 200건까지라 총계는 이것으로 센다(#1924). */
  async tally(academyId, { from = null, to = null, userId = "" } = {}) {
    if (!academyId || !connReady(academyId)) return {};
    const match = { decision: { $nin: ["trace", "view"] }, createdAt: { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) }, ...(userId ? { userId } : {}) };
    const rows = await AlterAuditLog(academyId).aggregate([{ $match: match }, { $group: { _id: "$decision", n: { $sum: 1 } } }]);
    return Object.fromEntries(rows.map((row) => [String(row._id), row.n]));
  },
  /** 기록의 userId(사용자 _id) → 이름. 지운 계정은 빠진다. */
  async names(academyId, userIds) {
    const ids = userIds.filter((id) => /^[a-f0-9]{24}$/i.test(id));
    if (!academyId || !ids.length || !connReady(academyId)) return {};
    const rows = await User(academyId).find({ _id: { $in: ids } }).select("userName").lean();
    return Object.fromEntries(rows.map((row) => [String(row._id), String(row.userName || "")]));
  },
  async purge(academyId, now) {
    if (!academyId || !connReady(academyId)) return 0;
    const result = await AlterAuditLog(academyId).deleteMany({ expiresAt: { $lte: now } });
    return result.deletedCount || 0;
  },
  async academyIds() {
    if (typeof Academy?.find !== "function") return [];
    const rows = await Academy.find({}).select("academyId").lean();
    return rows.map((row) => row.academyId).filter((id) => id && id !== "root");
  },
};

let store = mongoStore;
let lastPurged = 0;
let purgeStarted = false;

export const setAuditStore = (next) => {
  store = next || mongoStore;
};

export const resetAuditStore = () => {
  store = mongoStore;
  lastPurged = 0;
};

export const recordAlterAudit = async (input = {}) => {
  const record = toAuditRecord(input);
  if (!record.academyId || !record.expiresAt) return record;
  await store.insert(record.academyId, record);
  return record;
};

export const purgeExpiredAudits = async (academyId, now = new Date()) => store.purge(academyId, now);

export const purgeAllExpiredAudits = async (now = new Date()) => {
  const ids = await store.academyIds();
  let purged = 0;
  for (const id of ids) purged += await store.purge(id, now);
  lastPurged = purged;
  return purged;
};

/**
 * 하루 한 번 도는 정리. 실패하면 보관 기한이 지난 기록이 남으므로 조용히 넘기지 않고 남긴다.
 * 다음 날 다시 돈다.
 */
export const runAuditPurge = async (now = new Date()) => {
  try {
    return await purgeAllExpiredAudits(now);
  } catch (err) {
    logger.error(`alter audit purge failed: ${err?.message || err}`);
    return 0;
  }
};

/** Daily purge. Tests do not start it. */
export const startAuditPurge = () => {
  if (purgeStarted || String(process.env.NODE_ENV || "").trim() === "test") return;
  purgeStarted = true;
  cron.schedule("15 3 * * *", () => runAuditPurge());
};

/** 턴 노트 id → 붙는 조건(turnNotes/notes.js의 when). 턴 기록을 볼 때만 불러온다. */
const turnNoteConditions = async () => {
  try {
    const { TURN_NOTES } = await import("../alter/agent/turnNotes/notes.js");
    return Object.fromEntries(TURN_NOTES.map((note) => [note.id, note.when || ""]));
  } catch {
    return {};
  }
};

/**
 * owner: every academy and every field.
 * admin: own academy, summary fields.
 * manager and below: forbidden.
 * traces: 턴 기록(#875)만 읽는다. 소유자만, 노트 조건(noteWhen)을 함께 준다.
 * The view itself is stored and is not part of this response.
 */
export const viewAlterAudits = async ({
  user,
  academyId,
  queryAcademyId,
  from,
  to,
  traces = false,
  skipViews = false,
  tally = false,
  tallyUserId = "",
} = {}) => {
  const role = roleOf(user);
  const view = AUDIT_VIEW[role] || AUDIT_VIEW.manager;
  if (view.scope === "none" || (traces && role !== "owner")) {
    throw new AlterError("FORBIDDEN", 403, traces ? "턴 기록은 소유자만 볼 수 있습니다." : "감사 로그를 볼 권한이 없습니다.");
  }
  const own = String(academyId || "");
  if (view.scope === "own-academy" && !own) {
    throw new AlterError("INVALID_INPUT", 400, "학원이 필요합니다.");
  }
  const requested = String(queryAcademyId || "").trim();
  const academies =
    view.scope === "own-academy"
      ? [own]
      : requested
        ? [requested]
        : await store.academyIds();
  const fromDate = parseBound(from, "from");
  const toDate = parseBound(to, "to");
  const now = new Date();
  const raw = [];
  const names = {};
  let truncated = false;
  const tallied = {};
  for (const id of academies) {
    const rows = await store.list(id, { from: fromDate, to: toDate, limit: AUDIT_PAGE_LIMIT, traces, skipViews });
    if (tally && typeof store.tally === "function") for (const [k, n] of Object.entries(await store.tally(id, { from: fromDate, to: toDate, userId: String(tallyUserId || "") }))) tallied[k] = (tallied[k] || 0) + n;
    if (rows.length >= AUDIT_PAGE_LIMIT) truncated = true;
    const kept = rows.filter((row) => inRange(row, fromDate, toDate, now));
    raw.push(...kept);
    if (typeof store.names === "function") {
      const userIds = [...new Set(kept.map((row) => String(row.userId || "")).filter(Boolean))];
      names[id] = await store.names(id, userIds).catch(() => ({}));
    }
  }
  raw.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  await recordAlterAudit({
    academyId: own || academies[0] || requested,
    userId: String(user?._id || ""),
    role,
    decision: "view",
    reasonCode: traces ? "AUDIT_VIEW_TRACE" : "AUDIT_VIEW",
    kind: "audit",
    viewAcademyId: view.scope === "own-academy" ? own : requested || "*",
    viewFrom: from || "",
    viewTo: to || "",
  });
  const metrics = summarizeAudits(raw, { includeCost: role === "owner" });
  metrics.purged = lastPurged;
  const records = [];
  for (const row of raw) {
    const projected = projectAudit(row, role);
    if (!projected) continue;
    const name = names[row.academyId]?.[String(row.userId || "")];
    if (name) projected.userName = name;
    records.push(projected);
  }
  if (traces) return { records, metrics, truncated, limit: AUDIT_PAGE_LIMIT, noteWhen: await turnNoteConditions() };
  return { records, metrics, truncated, limit: AUDIT_PAGE_LIMIT, ...(tally && typeof store.tally === "function" ? { tally: tallied } : {}) };
};
