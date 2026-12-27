/**
 * 자료 백업과 되살리기는 파일이 많으면 몇 분이 걸려, 요청에 답한 뒤 뒤에서 돈다. 학원마다 한 번에 하나만 한다(Redis).
 * 어디까지 했는지를 Redis에 적어 두고 화면이 물어본다. 서버가 죽으면 잠금이 풀려 「끊김」으로 보인다.
 */
import { randomUUID } from "crypto";
import { client } from "../../_database/redis/index.js";
import { logger } from "../../log/logger.js";
import { isPlanError } from "../entitlement.js";
import { DriveError } from "./limits.js";

const LOCK_MS = 2 * 60 * 1000;
const BEAT_MS = 30 * 1000;
const STATUS_SECONDS = 7 * 24 * 60 * 60;
/** 진행을 적는 가장 짧은 사이 */
const REPORT_MS = 1000;

const MINE = 'if redis.call("get", KEYS[1]) == ARGV[1] then return';
const RELEASE = `${MINE} redis.call("del", KEYS[1]) else return 0 end`;
const EXTEND = `${MINE} redis.call("pexpire", KEYS[1], ${LOCK_MS}) else return 0 end`;

const lockKey = (academyId) => `drive-backup:${academyId}`;
const statusKey = (academyId) => `drive-backup-status:${academyId}`;
const onLock = (script, academyId, token) =>
  client.v4.eval(script, { keys: [lockKey(academyId)], arguments: [token] }).catch((err) => logger.error(`drive backup lock: ${err.message}`));

/** 잠금을 잡고 푸는 함수를 준다. 다른 일이 돌고 있으면 409. */
const hold = async (academyId) => {
  const token = randomUUID();
  if (!(await client.v4.set(lockKey(academyId), token, { NX: true, PX: LOCK_MS }))) throw new DriveError(409, "DRIVE_BACKUP_BUSY");
  const beat = setInterval(() => onLock(EXTEND, academyId, token), BEAT_MS);
  beat.unref();
  return async () => {
    clearInterval(beat);
    await onLock(RELEASE, academyId, token);
  };
};

const writeStatus = (academyId, status) => client.v4.set(statusKey(academyId), JSON.stringify(status), { EX: STATUS_SECONDS });
const readStatus = async (academyId) => JSON.parse((await client.v4.get(statusKey(academyId))) ?? "null");

/**
 * 마지막 일의 상태. 한 적이 없으면 null.
 * @returns {Promise<{ kind: "backup"|"restore", title: string, state: "running"|"done"|"failed"|"stopped", done: number, total: number, endedAt?: string, result?: Object, code?: string }|null>}
 */
export const jobStatus = async (academyId) => {
  const status = await readStatus(academyId);
  if (status?.state !== "running" || (await client.v4.get(lockKey(academyId)))) return status;
  // 두 번 읽는 사이에 끝난 것일 수 있다. 끝난 상태는 잠금을 풀기 전에 적으므로 다시 읽으면 보인다.
  const again = await readStatus(academyId);
  return again?.state === "running" ? { ...again, state: "stopped" } : again;
};

/** 화면이 글을 찾을 수 있는 오류만 코드를 준다. 나머지는 로그에만 남긴다. */
const codeOf = (err) => (err instanceof DriveError || isPlanError(err) ? err.code : undefined);

/**
 * 뒤에서 도는 일을 시작한다.
 * @param {string} academyId
 * @param {{ kind: "backup"|"restore", title: string }} job
 * @param {(report: (done: number, total: number) => void) => Promise<Object>} work 결과의 숫자를 준다
 * @returns {Promise<{ finished: Promise<void> }>} 시작하면 바로 답한다. finished는 던지지 않는다(시험이 기다린다)
 */
export const startJob = async (academyId, job, work) => {
  const release = await hold(academyId);
  const status = { ...job, state: "running", done: 0, total: 0, startedAt: new Date().toISOString() };
  try {
    await writeStatus(academyId, status);
  } catch (err) {
    await release();
    throw err;
  }
  // 앞서 적던 진행이 끝난 상태를 덮지 않도록 한 줄로 적는다.
  let writing = Promise.resolve();
  const write = (next) => {
    writing = writing.then(() => writeStatus(academyId, next)).catch((err) => logger.error(`drive backup status: ${err.message}`));
    return writing;
  };
  let reportedAt = 0;
  const report = (done, total) => {
    Object.assign(status, { done, total });
    if (Date.now() - reportedAt < REPORT_MS) return;
    reportedAt = Date.now();
    write({ ...status });
  };
  const run = async () => {
    try {
      const result = await work(report);
      Object.assign(status, { state: "done", result });
    } catch (err) {
      logger.error(`drive ${job.kind} failed (${academyId} ${job.title}): ${err.message}`);
      Object.assign(status, { state: "failed", code: codeOf(err) });
    }
    await write({ ...status, endedAt: new Date().toISOString() });
    await release();
  };
  return { finished: run() };
};

/** 뒤에서 도는 일과 겹치면 안 되는 짧은 일. 돌고 있으면 409. */
export const alone = async (academyId, work) => {
  const release = await hold(academyId);
  try {
    return await work();
  } finally {
    await release();
  }
};
