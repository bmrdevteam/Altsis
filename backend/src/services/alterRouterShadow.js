/**
 * Alter 모델 라우터 그림자 호출(#871)의 저장 쪽: 하루 카운터와 사용량 기록.
 * 카운터 키는 하루 단위라 이틀 뒤 저절로 지운다.
 * routing/shadowBudget.js의 { get, incr } 꼴을 Redis로 채운다.
 * Redis를 못 읽거나 늦으면 상한에 닿은 것으로 보고(무한대) 그림자 호출을 하지 않는다.
 */

import { client } from "../_database/redis/index.js";
import { logAIUsage } from "./aiUsage.js";

export const SHADOW_COUNTER_TTL_SECONDS = 2 * 24 * 60 * 60;
const REDIS_WAIT_MS = 500;

const bounded = async (work) => {
  let timer;
  try {
    return await Promise.race([
      work(),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(Number.POSITIVE_INFINITY), REDIS_WAIT_MS);
      }),
    ]);
  } catch {
    return Number.POSITIVE_INFINITY;
  } finally {
    clearTimeout(timer);
  }
};

export const shadowCounter = {
  get: (key) => bounded(async () => Number(await client.v4.get(key)) || 0),
  incr: (key, by = 1) =>
    bounded(async () => {
      const next = Number(await client.v4.incrBy(key, Math.max(0, Math.floor(Number(by) || 0))));
      await client.v4.expire(key, SHADOW_COUNTER_TTL_SECONDS);
      return next;
    }),
};

/** 그림자 호출이 쓴 토큰을 학원 사용량에 남긴다(학원 키로 불렀으므로). */
export const logShadowUsage = (academyId, entry) => logAIUsage(academyId, entry);
