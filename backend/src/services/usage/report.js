/**
 * 소유자 「사용량」 화면의 한 달 보고서. 모든 학원을 한 줄씩, 읽기만 한다.
 *
 * 파일 전송과 접속은 AWS 기록에서 온다(docs/usage-logs.md). 기록을 켜지 않았고 쌓인 것도 없으면 0이 아니라 null이다.
 * 사용자 수와 저장 용량은 지금 값만 있으므로 지난달에는 null이다.
 */
import { hasAcademyConnection } from "../../_database/mongodb/index.js";
import { KNOWN_BOTS } from "../../constants/bots.js";
import { logger } from "../../log/logger.js";
import { AIUsageLog } from "../../models/AIUsageLog.js";
import { UsageStat } from "../../models/UsageStat.js";
import { costMonthWindow } from "../aiCostReport.js";
import { LOGGED_ALT_TOKENS } from "../../constants/aiAltRates.js";
import { countActiveSeats, normalizePlans } from "../entitlement.js";

/** 주소로 학원을 알 수 없는 접속을 두는 곳(logJob.js) */
const NO_ACADEMY = "root";
/** UsageStat은 90일만 남긴다(UsageStat.js). 온전히 남아 있는 달은 이번 달과 앞의 두 달이다. */
const PAST_MONTHS = 2;
const TOP_BOTS = 10;

const PURPOSES = new Map(KNOWN_BOTS.map(({ name, purpose }) => [name, purpose]));

const monthsBefore = (month, step) => {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 1 - step, 1)).toISOString().slice(0, 7);
};

/** @returns {{ month: string, from: Date, to: Date, isCurrent: boolean, firstMonth: string }|null} 꼴이 틀리면 null */
export const usageMonth = (month, now = new Date()) => {
  const window = costMonthWindow(month, now);
  const current = costMonthWindow("", now).month;
  return window && { ...window, isCurrent: window.month === current, firstMonth: monthsBefore(current, PAST_MONTHS) };
};

/** 한 달의 줄을 열쇠별로 더한다. 날짜는 UTC라 한국의 달과 9시간 어긋난다(RequestStat과 같다). */
const sumRows = (academyId, month) =>
  UsageStat(academyId).aggregate([
    { $match: { date: { $gte: `${month}-01`, $lte: `${month}-31` }, kind: { $in: ["mcp", "file", "visit"] } } },
    { $group: { _id: { kind: "$kind", key: { $cond: [{ $eq: ["$kind", "visit"] }, "$key", ""] } }, count: { $sum: "$count" }, bytes: { $sum: "$bytes" } } },
  ]);

/** 지난달 AI: 이번 달의 plans.ctrl.usedTokens와 같이 기본 키로 쓴 것만 */
const pastAiTokens = async (academyId, { from, to }) => {
  const [row] = await AIUsageLog(academyId).aggregate([
    { $match: { createdAt: { $gte: from, $lt: to }, provider: { $ne: "mcp" }, keySource: { $ne: "academy" } } },
    { $group: { _id: null, tokens: { $sum: LOGGED_ALT_TOKENS } } },
  ]);
  return row?.tokens || 0;
};

/** 접속 줄 → 사람·AI 봇·검색 봇·그 밖 */
export const groupVisits = (rows) => {
  const visits = { person: 0, ai: 0, search: 0, other: 0 };
  const bots = [];
  for (const { _id, count } of rows) {
    if (_id.kind !== "visit") continue;
    const name = _id.key.startsWith("bot:") ? _id.key.slice("bot:".length) : "";
    if (!name) {
      visits[_id.key === "person" ? "person" : "other"] += count;
      continue;
    }
    // 목록에서 뺀 봇의 옛 줄은 「그 밖」이다
    const purpose = PURPOSES.get(name);
    visits[!purpose ? "other" : purpose === "search" ? "search" : "ai"] += count;
    if (purpose) bots.push({ name, purpose, count });
  }
  return { visits, bots };
};

const topBots = (lists) => {
  const byName = new Map();
  for (const bot of lists.flat()) byName.set(bot.name, { ...bot, count: bot.count + (byName.get(bot.name)?.count || 0) });
  return [...byName.values()].sort((a, b) => b.count - a.count).slice(0, TOP_BOTS);
};

const sumOf = (rows, kind, field) => rows.filter(({ _id }) => _id.kind === kind).reduce((sum, row) => sum + row[field], 0);

const readAcademy = async (academy, window) => {
  const { academyId, academyName } = academy;
  const plans = normalizePlans(academy);
  const { isCurrent } = window;
  const [rows, seats, tokens] = await Promise.all([
    sumRows(academyId, window.month),
    isCurrent ? countActiveSeats(academyId) : null,
    isCurrent ? plans.ctrl.usedTokens : pastAiTokens(academyId, window),
  ]);
  return {
    academyId,
    academyName,
    seats: { used: seats, limit: plans.alt.enabled ? plans.alt.seasonSeatLimit : null },
    storage: { used: isCurrent ? plans.shift.usedBytes : null, limit: plans.shift.storageLimitBytes },
    files: { used: sumOf(rows, "file", "bytes"), limit: null },
    ai: { used: tokens, limit: plans.ctrl.enabled ? plans.ctrl.tokenLimit : null },
    mcp: { used: sumOf(rows, "mcp", "count"), limit: null },
    ...groupVisits(rows),
  };
};

/** 한 학원의 데이터베이스를 못 읽어도 나머지는 보인다 */
const safely = async (academyId, work) => {
  if (!hasAcademyConnection(academyId)) return null;
  try {
    return await work();
  } catch (err) {
    logger.warn(`usage report failed for ${academyId}: ${err.message}`);
    return null;
  }
};

/**
 * @param {object[]} academies 학원 문서(root 제외)
 * @param {object} window usageMonth 결과
 */
export const getUsageReport = async (academies, window, logsOn = Boolean(String(process.env.USAGE_LOG_BUCKET || "").trim())) => {
  const [rows, unknown] = await Promise.all([
    Promise.all(academies.map(async (academy) => ({ academy, row: await safely(academy.academyId, () => readAcademy(academy, window)) }))),
    safely(NO_ACADEMY, async () => groupVisits(await sumRows(NO_ACADEMY, window.month))),
  ]);
  const read = rows.map(({ row }) => row).filter(Boolean);
  const seen = ({ visits }) => Object.values(visits).some(Boolean);
  const hasVisits = logsOn || read.some(seen) || Boolean(unknown && seen(unknown));
  const hasFiles = logsOn || read.some(({ files }) => files.used > 0);
  return {
    month: window.month,
    firstMonth: window.firstMonth,
    academies: read.map(({ bots, visits, files, ...row }) => ({
      ...row,
      files: hasFiles ? files : { ...files, used: null },
      visits: hasVisits ? visits : null,
    })),
    failed: rows.filter(({ row }) => !row).map(({ academy }) => academy.academyName),
    unknownVisits: hasVisits && unknown ? unknown.visits : null,
    bots: topBots([...read.map(({ bots }) => bots), unknown?.bots || []]),
  };
};
