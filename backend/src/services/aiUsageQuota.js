/**
 * AI 사용자별 일일 Alt 한도
 * 기본 모델 10,000 토큰이 1 Alt이고 상위 모델은 배수로 센다(constants/aiAltRates.js).
 * 여기의 「토큰」은 배수를 곱한 토큰이다. 하루는 학교 시간대의 0시에 시작한다.
 */
import mongoose from "mongoose";
import { AI_ERRORS } from "./aiPromptPolicy.js";
import { ACADEMY_TOKEN_LIMIT } from "../messages/index.js";
import { normalizePlans, persistCtrlUsageMonth, planError } from "./entitlement.js";
import { resolveAiKeySource } from "./aiCredentials.js";
import { dailyAltsFor } from "./aiUsageLimits.js";
import { LOGGED_ALT_TOKENS, TOKENS_PER_ALT } from "../constants/aiAltRates.js";
import { addDays, dayKey, schoolTimeZone, startOfDayUtc } from "../utils/schoolTime.js";

export { TOKENS_PER_ALT };

/** 소유자 기본 키를 쓰는데 아카데미 월 토큰 한도가 정해지지 않음(403) */
export const PLATFORM_KEY_LIMIT_REQUIRED = "PLATFORM_KEY_LIMIT_REQUIRED";

/**
 * @param {number} tokens
 * @returns {number}
 */
export const tokensToAlts = (tokens) => {
  const n = Math.max(0, Number(tokens) || 0);
  return Math.round((n / TOKENS_PER_ALT) * 1e6) / 1e6;
};

/**
 * @param {number} alts
 * @returns {number}
 */
export const altsToTokens = (alts) => {
  const n = Math.max(0, Number(alts) || 0);
  return Math.floor(n * TOKENS_PER_ALT);
};

/**
 * @param {Date} [now]
 * @returns {{ from: Date, to: Date }}
 */
export const getDayWindowUTC = (now = new Date()) => {
  const from = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
  const to = new Date(from);
  to.setUTCDate(to.getUTCDate() + 1);
  return { from, to };
};

/**
 * 학교 시간대의 오늘(0시부터 다음 날 0시 전까지). 사용자 일일 Alt 한도가 쓴다.
 * @param {{ timezone?: string }} [academy]
 * @param {Date} [now]
 */
export const getSchoolDayWindow = (academy, now = new Date()) => {
  const zone = schoolTimeZone({ academy });
  const today = dayKey(now, zone);
  return { from: startOfDayUtc(today, zone), to: startOfDayUtc(addDays(today, 1), zone) };
};

const toObjectId = (id) => {
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (mongoose.Types.ObjectId.isValid(id)) {
    return new mongoose.Types.ObjectId(String(id));
  }
  return id;
};

/**
 * @param {string} academyId
 * @param {import("mongoose").Types.ObjectId|string} userObjectId
 * @param {Date} from
 * @param {Date} to
 * @returns {Promise<{ usedTokens: number, requests: number }>}
 */
export const sumUserTokens = async (academyId, userObjectId, from, to) => {
  const { AIUsageLog } = await import("../models/index.js");
  const rows = await AIUsageLog(academyId).aggregate([
    {
      $match: {
        user: toObjectId(userObjectId),
        createdAt: { $gte: from, $lt: to },
      },
    },
    {
      $group: {
        _id: null,
        usedTokens: { $sum: LOGGED_ALT_TOKENS },
        requests: { $sum: 1 },
      },
    },
  ]);
  return {
    usedTokens: rows[0]?.usedTokens || 0,
    requests: rows[0]?.requests || 0,
  };
};

/**
 * 소유자 기본 키(platform)는 아카데미 월 토큰 한도가 정해져 있을 때만 쓸 수 있다.
 * 한도를 정하지 않은 아카데미가 소유자 키를 제한 없이 쓰지 않도록 막는다.
 * 자체 키(academy)를 쓰는 아카데미에는 적용하지 않는다.
 * @param {Object} academy - loadAcademyForAi() 결과
 */
export const assertPlatformKeyAllowance = (academy) => {
  if (resolveAiKeySource(academy) !== "platform") return;
  const plans = normalizePlans(academy);
  if (!plans.ctrl.enabled) return;
  if (plans.ctrl.tokenLimit == null) {
    throw planError(PLATFORM_KEY_LIMIT_REQUIRED);
  }
  if (plans.ctrl.usedTokens >= plans.ctrl.tokenLimit) {
    throw planError(ACADEMY_TOKEN_LIMIT);
  }
};

/**
 * 아카데미 단위 소유자 키 한도를 먼저 보고, 사용자별 일일 Alt 한도를 본다.
 * @param {string} academyId
 * @param {Object} user - req.user (_id, userId, userName)
 * @param {Object} academy - loadAcademyForAi() 결과 (aiKeySource, aiUsageLimits)
 */
export const assertAiUserQuota = async (academyId, user, academy) => {
  await persistCtrlUsageMonth(academy);
  assertPlatformKeyAllowance(academy);

  const limitTokens = altsToTokens(await dailyAltsFor(academyId, user, academy));
  if (limitTokens <= 0) return;

  const { from, to } = getSchoolDayWindow(academy);
  const { usedTokens } = await sumUserTokens(academyId, user._id, from, to);
  if (usedTokens >= limitTokens) {
    const err = new Error(AI_ERRORS.USAGE_LIMIT_EXCEEDED);
    err.status = 403;
    err.code = AI_ERRORS.USAGE_LIMIT_EXCEEDED;
    throw err;
  }
};

/**
 * @param {string} academyId
 * @param {Object} user
 * @param {Object} academy
 */
export const getMyAiUsage = async (academyId, user, academy) => {
  const limitAlts = await dailyAltsFor(academyId, user, academy);
  const { from, to } = getSchoolDayWindow(academy);
  const { usedTokens, requests } = await sumUserTokens(
    academyId,
    user._id,
    from,
    to
  );
  const usedAlts = tokensToAlts(usedTokens);
  const remainingAlts =
    limitAlts != null ? Math.max(0, Math.round((limitAlts - usedAlts) * 1e6) / 1e6) : null;

  return {
    period: "day",
    usedTokens,
    usedAlts,
    requests,
    limitEnabled: limitAlts != null,
    limitAlts,
    remainingAlts,
    resetsAt: to,
    tokensPerAlt: TOKENS_PER_ALT,
    // 하위 호환 (구 클라이언트)
    limitTokens: limitAlts != null ? altsToTokens(limitAlts) : null,
    remainingTokens:
      limitAlts != null ? Math.max(0, altsToTokens(limitAlts) - usedTokens) : null,
  };
};
