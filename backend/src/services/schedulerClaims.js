/**
 * 스케줄러가 한 번 울릴 것을 한 번만 처리하게 하는 표시(Redis SET NX). services/scheduler.js가 쓴다.
 */
import { client } from "../_database/redis/index.js";
import { logger } from "../log/logger.js";

const DEDUP_TTL = 24 * 60 * 60; // 24시간 (초)

/**
 * 원자적 처리 클레임 (SET NX).
 * @param {string} key
 * @returns {Promise<boolean|null>} true=클레임 성공, false=이미 처리됨, null=Redis 오류(큐 유지)
 */
export async function tryClaimProcessed(key) {
  try {
    const result = await client.v4.set(key, "1", {
      NX: true,
      EX: DEDUP_TTL,
    });
    return result === "OK";
  } catch (err) {
    logger.error(`Redis tryClaimProcessed failed: ${err.message}`);
    return null;
  }
}

/**
 * 이번에 울릴 한 번을 가리키는 키. 울리기로 한 시각을 넣는다: 시각을 고쳐 다시 잡은 알림은 다른 한 번이다.
 * 항목의 id만 쓰면 한 번 울린 뒤 24시간 안에 다시 잡은 알림이 중복으로 버려진다.
 */
export const dedupKeyOf = (kind, academyId, entityId, dueAt) =>
  `scheduler:dedup:${kind}:${academyId}:${entityId}:${dueAt}`;

/** 발송 실패 시 재시도를 위해 dedup 클레임을 해제한다. */
export async function releaseClaim(key) {
  try {
    await client.v4.del(key);
  } catch (err) {
    logger.error(`Redis releaseClaim failed: ${err.message}`);
  }
}
