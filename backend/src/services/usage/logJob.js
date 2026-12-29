/**
 * 하루 한 번: AWS가 S3에 남긴 접근 기록을 읽어 「접속」과 「파일 전송」을 학원·날짜마다 적는다.
 *
 * 켜려면 두 가지가 있어야 한다(순서: docs/usage-logs.md).
 *   1. AWS에서 CloudFront와 S3의 접근 기록을 한 버킷에 남기게 한다.
 *   2. 서버에 그 버킷 이름을 준다: USAGE_LOG_BUCKET. 없으면 아무것도 하지 않는다.
 *
 * 기록은 늦게 올 수 있어 지난 이틀을 날마다 처음부터 다시 세고, 더하지 않고 그 값으로 바꿔 적는다.
 * 그래서 서버가 여러 대이거나 두 번 돌아도 결과가 같다. 원본은 IP 주소가 들어 있어 버킷의 수명 규칙이 7일 뒤 지운다.
 */
import { promisify } from "util";
import { gunzip } from "zlib";
import cron from "node-cron";
import { hasAcademyConnection } from "../../_database/mongodb/index.js";
import { client } from "../../_database/redis/index.js";
import { fileS3 } from "../../_s3/fileBucket.js";
import { logger } from "../../log/logger.js";
import { UsageStat, usageExpiry } from "../../models/UsageStat.js";
import { ROOT_ACADEMY_ID } from "../../utils/ownerBootstrap.js";
import { FILE_STORAGE_CATEGORIES, PROFILE_STORAGE_CATEGORIES } from "../academyStorage.js";
import { readFileLine, visitReader } from "./accessLogs.js";
import { usageDay } from "./meter.js";

const LOCK_SECONDS = 6 * 60 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;
/** 다시 세는 지난 날 수. 버킷이 원본을 두는 날(7일)보다 짧아야 한다. */
const RECOUNT_DAYS = 2;
/** 한꺼번에 받는 기록 파일 수 */
const AT_ONCE = 8;

const unzip = promisify(gunzip);

/** 버킷 안의 자리. AWS에서 기록을 켤 때 적는 앞부분과 같아야 한다. */
const PLACES = { visit: "visits/", file: "files/" };

/** S3 키 → { academyId, key }. 저장 용량의 분류를 그대로 쓴다. */
const fileOwner = (path) => {
  const [first, second] = path.split("/");
  for (const academyId of [first, second]) {
    const found = [...FILE_STORAGE_CATEGORIES, ...PROFILE_STORAGE_CATEGORIES].find(({ prefix }) => path.startsWith(prefix(academyId)));
    if (found) return { academyId, key: found.key };
  }
  return { academyId: first, key: "other" };
};

const READERS = {
  visit: visitReader,
  file: () => (line) => {
    const read = readFileLine(line);
    return read && { ...read, ...fileOwner(read.path) };
  },
};

/** since 뒤에 온 기록 파일의 키 */
const listLogs = async (bucket, prefix, since) => {
  const keys = [];
  let ContinuationToken;
  do {
    const page = await fileS3.listObjectsV2({ Bucket: bucket, Prefix: prefix, ContinuationToken }).promise();
    for (const { Key, LastModified } of page.Contents || []) if (LastModified >= since) keys.push(Key);
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);
  return keys;
};

const readLog = async (bucket, key) => {
  const { Body } = await fileS3.getObject({ Bucket: bucket, Key: key }).promise();
  const zipped = Body[0] === 0x1f && Body[1] === 0x8b;
  return String(zipped ? await unzip(Body) : Body).split("\n");
};

/**
 * 기록을 읽어 학원·날짜·열쇠마다 더한다. 주소로 학원을 알 수 없는 것은 뿌리 학원에 모은다.
 * @returns {Promise<Map<string, { date: string, key: string, count: number, bytes: number }[]>>} 학원 → 줄
 */
export const countLogs = async (bucket, kind, now) => {
  const days = Array.from({ length: RECOUNT_DAYS }, (_, i) => usageDay(now.getTime() - (i + 1) * DAY_MS));
  const since = new Date(`${days[days.length - 1]}T00:00:00Z`);
  const keys = await listLogs(bucket, PLACES[kind], since);
  const sums = new Map();
  for (let at = 0; at < keys.length; at += AT_ONCE) {
    const files = await Promise.all(keys.slice(at, at + AT_ONCE).map((key) => readLog(bucket, key)));
    for (const lines of files) {
      const read = READERS[kind]();
      for (const line of lines) {
        const found = read(line);
        if (!found || !days.includes(found.date)) continue;
        const academyId = hasAcademyConnection(found.academyId) ? found.academyId : ROOT_ACADEMY_ID;
        const id = `${academyId} ${found.date} ${found.key}`;
        const sum = sums.get(id) || { academyId, date: found.date, key: found.key, count: 0, bytes: 0 };
        sum.count += 1;
        sum.bytes += found.bytes;
        sums.set(id, sum);
      }
    }
  }
  const byAcademy = new Map();
  for (const { academyId, ...row } of sums.values()) byAcademy.set(academyId, [...(byAcademy.get(academyId) || []), row]);
  return byAcademy;
};

const save = (academyId, kind, rows) =>
  UsageStat(academyId).bulkWrite(
    rows.map(({ date, key, count, bytes }) => ({
      updateOne: { filter: { date, kind, key }, update: { $set: { count, bytes, expiresAt: usageExpiry(date) } }, upsert: true },
    })),
    { ordered: false }
  );

export const runUsageLogs = async (now = new Date(), bucket = String(process.env.USAGE_LOG_BUCKET || "").trim()) => {
  if (!bucket) return;
  try {
    if (!(await client.v4.set("usage-logs", "1", { NX: true, EX: LOCK_SECONDS }))) return;
  } catch (err) {
    logger.error(`usage logs lock failed: ${err.message}`);
    return;
  }
  for (const kind of Object.keys(PLACES)) {
    try {
      for (const [academyId, rows] of await countLogs(bucket, kind, now)) await save(academyId, kind, rows);
    } catch (err) {
      // 하나가 실패해도 다른 하나는 한다. 빠진 날은 내일 다시 센다.
      logger.error(`usage logs failed (${kind}): ${err.message}`);
    }
  }
};

/** 매일 04:20(서버 시각). 서버 시각이 UTC든 한국이든 어제 기록이 들어온 뒤이거나, 다음 날 다시 세며 채워진다. */
export const startUsageLogJob = () => cron.schedule("20 4 * * *", () => runUsageLogs());
