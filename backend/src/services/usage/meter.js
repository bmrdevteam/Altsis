/**
 * 사용량을 메모리에 모았다가 10초마다 한 번에 더한다. 요청 하나마다 데이터베이스에 쓰지 않게 하려는 것이다.
 *
 * 더하기($inc)라서 서버가 여러 대여도 합계가 맞는다. 서버가 갑자기 꺼지면 마지막 10초 안쪽만 빠진다.
 */
import { hasAcademyConnection } from "../../_database/mongodb/index.js";
import { logger } from "../../log/logger.js";
import { RequestStat } from "../../models/RequestStat.js";
import { UsageStat, usageExpiry } from "../../models/UsageStat.js";

const FLUSH_MS = 10 * 1000;
const MINUTE_MS = 60 * 1000;

/** 학원 → { days: 날짜 → 합계, rows: 「날짜 종류 열쇠」 → 나눈 줄 } */
let pending = new Map();
/** 「학원 종류 열쇠」 → { minute, count }. 1분은 비우는 10초보다 길어서 따로 둔다. */
const minutes = new Map();

/** 사용량 줄의 날짜 열쇠. 이미 쌓인 RequestStat과 이어지도록 UTC 날짜다. */
export const usageDay = (now) => new Date(now).toISOString().slice(0, 10);

const getOrMake = (map, key, make) => {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
};

const bucketOf = (academyId) => getOrMake(pending, academyId, () => ({ days: new Map(), rows: new Map() }));

const countThisMinute = (id, now) => {
  const minute = Math.floor(now / MINUTE_MS);
  const seen = minutes.get(id);
  const count = seen?.minute === minute ? seen.count + 1 : 1;
  minutes.set(id, { minute, count });
  return count;
};

const addRow = (academyId, { kind, key, bytes, ...about }, now) => {
  const date = usageDay(now);
  const row = getOrMake(bucketOf(academyId).rows, `${date} ${kind} ${key}`, () => ({ date, kind, key, count: 0, bytes: 0, peak: 0 }));
  Object.assign(row, about);
  row.count += 1;
  row.bytes += bytes;
  row.peak = Math.max(row.peak, countThisMinute(`${academyId} ${kind} ${key}`, now));
};

/**
 * 로그인한 사람이 화면에서 보낸 요청 하나.
 * @param {{ academyId: string, user: string, userId: string, ms: number, dataIn: number, dataOut: number }} request
 */
export const recordRequest = ({ academyId, user, userId, ms, dataIn, dataOut }, now = Date.now()) => {
  const date = usageDay(now);
  const day = getOrMake(bucketOf(academyId).days, date, () => ({
    date,
    requests: 0,
    totalResponseTime: 0,
    dataIn: 0,
    dataOut: 0,
    users: new Set(),
  }));
  day.requests += 1;
  day.totalResponseTime += ms;
  day.dataIn += dataIn;
  day.dataOut += dataOut;
  day.users.add(userId);
  addRow(academyId, { kind: "user", key: String(user), bytes: dataOut }, now);
};

/**
 * 바깥 AI가 MCP로 부른 한 번. 한도를 넘겨 거절한 것도 서버가 받은 것이라 센다.
 * @param {{ academyId: string, connection: string, user: string, name: string, dataOut: number }} call
 */
export const recordMcpCall = ({ academyId, connection, user, name, dataOut }, now = Date.now()) =>
  addRow(academyId, { kind: "mcp", key: connection, user, name, bytes: dataOut }, now);

const dayOp = ({ date, users, ...sums }) => ({
  updateOne: { filter: { date }, update: { $inc: sums, $addToSet: { uniqueUsers: { $each: [...users] } } }, upsert: true },
});

const rowOp = ({ date, kind, key, count, bytes, peak, ...about }) => ({
  updateOne: {
    filter: { date, kind, key },
    update: { $inc: { count, bytes }, $max: { peak }, $set: { ...about, expiresAt: usageExpiry(date) } },
    upsert: true,
  },
});

const write = async (model, ops) => {
  if (!ops.length) return;
  try {
    await model.bulkWrite(ops, { ordered: false });
  } catch (err) {
    // 일부가 들어갔는지 알 수 없어 다시 더하지 않는다. 두 번 세는 것보다 10초를 빠뜨리는 편이 낫다.
    logger.warn(`usage meter write failed: ${err.message}`);
  }
};

/** 모아 둔 것을 데이터베이스에 더한다. */
export const flushUsage = async (now = Date.now()) => {
  const ready = pending;
  pending = new Map();
  const minute = Math.floor(now / MINUTE_MS);
  for (const [id, seen] of minutes) if (seen.minute < minute) minutes.delete(id);
  for (const [academyId, { days, rows }] of ready) {
    if (!hasAcademyConnection(academyId)) continue; // 그사이 지운 학원
    await write(RequestStat(academyId), [...days.values()].map(dayOp));
    await write(UsageStat(academyId), [...rows.values()].map(rowOp));
  }
};

/** 서버가 켜질 때 한 번 부른다. */
export const startUsageMeter = () => setInterval(() => flushUsage(), FLUSH_MS).unref();
