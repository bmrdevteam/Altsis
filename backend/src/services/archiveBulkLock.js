/**
 * 기록 양식 일괄 등록 잠금.
 * 학교+양식 라벨 하나를 Redis에 잠시 잡아, 잠근 사람만 그 양식을 저장하게 한다.
 */

import { randomUUID } from "crypto";
import { client } from "../_database/redis/index.js";
import { logger } from "../log/logger.js";

export const ARCHIVE_BULK_LOCK_TTL_SECONDS = 10 * 60;
export const ARCHIVE_BULK_LOCK_HELD = "ARCHIVE_BULK_LOCK_HELD";
export const ARCHIVE_BULK_LOCK_UNAVAILABLE = "ARCHIVE_BULK_LOCK_UNAVAILABLE";

export class ArchiveBulkLockError extends Error {
  constructor() {
    super(ARCHIVE_BULK_LOCK_UNAVAILABLE);
    this.name = "ArchiveBulkLockError";
  }
}

/**
 * @param {string} academyId
 * @param {string} schoolId
 * @param {string} label
 * @returns {string}
 */
export function archiveBulkLockKey(academyId, schoolId, label) {
  return `archive-bulk:${academyId}:${schoolId}:${encodeURIComponent(
    String(label)
  )}`;
}

/**
 * @param {string | null | undefined} raw
 * @returns {{ userId: string, userName: string, lockId: string } | null}
 */
function parseLock(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed?.userId || !parsed?.lockId) return null;
    return {
      userId: String(parsed.userId),
      userName: typeof parsed.userName === "string" ? parsed.userName : "",
      lockId: String(parsed.lockId),
    };
  } catch {
    return null;
  }
}

/**
 * @param {{ academyId: string, schoolId: string, label: string }} params
 */
export async function readArchiveBulkLock({ academyId, schoolId, label }) {
  try {
    const raw = await client.v4.get(
      archiveBulkLockKey(academyId, schoolId, label)
    );
    return parseLock(raw);
  } catch (err) {
    logger.error(`archive bulk lock read failed: ${err.message}`);
    throw new ArchiveBulkLockError();
  }
}

/**
 * 비어 있으면 선점한다. 같은 사용자가 다시 누르면 새 lockId로 이어받는다.
 * @param {{ academyId: string, schoolId: string, label: string, userId: unknown, userName?: string }} params
 */
export async function acquireArchiveBulkLock({
  academyId,
  schoolId,
  label,
  userId,
  userName,
}) {
  const key = archiveBulkLockKey(academyId, schoolId, label);
  const uid = String(userId);
  const name = typeof userName === "string" ? userName : "";
  const lockId = randomUUID();
  const value = JSON.stringify({ userId: uid, userName: name, lockId });

  try {
    const created = await client.v4.set(key, value, {
      NX: true,
      EX: ARCHIVE_BULK_LOCK_TTL_SECONDS,
    });
    if (created === "OK") {
      return { acquired: true, lockId, userId: uid, userName: name };
    }

    const current = parseLock(await client.v4.get(key));
    if (current && current.userId === uid) {
      const nextId = randomUUID();
      const next = JSON.stringify({
        userId: uid,
        userName: name,
        lockId: nextId,
      });
      await client.v4.set(key, next, { EX: ARCHIVE_BULK_LOCK_TTL_SECONDS });
      return { acquired: true, lockId: nextId, userId: uid, userName: name };
    }

    return {
      acquired: false,
      holderId: current?.userId || "",
      holderName: current?.userName || "",
    };
  } catch (err) {
    if (err instanceof ArchiveBulkLockError) throw err;
    logger.error(`archive bulk lock acquire failed: ${err.message}`);
    throw new ArchiveBulkLockError();
  }
}

/**
 * 팝업이 열려 있는 동안 같은 lockId로 TTL을 연장한다.
 * @param {{ academyId: string, schoolId: string, label: string, userId: unknown, lockId: string }} params
 */
export async function renewArchiveBulkLock({
  academyId,
  schoolId,
  label,
  userId,
  lockId,
}) {
  const key = archiveBulkLockKey(academyId, schoolId, label);
  try {
    const current = parseLock(await client.v4.get(key));
    if (
      !current ||
      current.userId !== String(userId) ||
      current.lockId !== String(lockId)
    ) {
      return {
        renewed: false,
        holderId: current?.userId || "",
        holderName: current?.userName || "",
      };
    }

    const refreshed = await client.v4.set(key, JSON.stringify(current), {
      XX: true,
      EX: ARCHIVE_BULK_LOCK_TTL_SECONDS,
    });
    if (refreshed !== "OK") {
      return { renewed: false, holderId: "", holderName: "" };
    }
    return {
      renewed: true,
      lockId: current.lockId,
      userId: current.userId,
      userName: current.userName,
    };
  } catch (err) {
    logger.error(`archive bulk lock renew failed: ${err.message}`);
    throw new ArchiveBulkLockError();
  }
}

/**
 * lockId가 같을 때만 지운다. 이미 없거나 다른 잠금이면 지우지 않는다.
 * @param {{ academyId: string, schoolId: string, label: string, lockId: string }} params
 */
export async function releaseArchiveBulkLock({
  academyId,
  schoolId,
  label,
  lockId,
}) {
  const key = archiveBulkLockKey(academyId, schoolId, label);
  try {
    const current = parseLock(await client.v4.get(key));
    if (!current) return { released: true };
    if (current.lockId !== String(lockId)) return { released: false };
    await client.v4.del(key);
    return { released: true };
  } catch (err) {
    logger.error(`archive bulk lock release failed: ${err.message}`);
    throw new ArchiveBulkLockError();
  }
}
