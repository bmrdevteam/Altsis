/**
 * AI 사용자별 일일 Alt 한도
 * 1 Alt = 10,000 토큰
 */
import mongoose from "mongoose";
import { AI_ERRORS } from "./aiPromptPolicy.js";
import { ACADEMY_TOKEN_LIMIT } from "../messages/index.js";
import { normalizePlans, persistCtrlUsageMonth, planError } from "./entitlement.js";
import { resolveAiKeySource } from "./aiCredentials.js";

/** 소유자 기본 키를 쓰는데 아카데미 월 토큰 한도가 정해지지 않음(403) */
export const PLATFORM_KEY_LIMIT_REQUIRED = "PLATFORM_KEY_LIMIT_REQUIRED";

/** 1 Alt = 10,000 tokens */
export const TOKENS_PER_ALT = 10_000;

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
        usedTokens: { $sum: "$totalTokens" },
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
 * @param {Object} [limits]
 * @returns {{ enabled: boolean, dailyUserAlts: number }}
 */
export const normalizeAiUsageLimits = (limits) => {
  const enabled = !!limits?.enabled;
  let dailyUserAlts = Number(limits?.dailyUserAlts);
  if (!Number.isFinite(dailyUserAlts) || dailyUserAlts < 0) {
    // 레거시 monthlyUserTokens → Alt 환산
    const legacyTokens = Number(limits?.monthlyUserTokens);
    dailyUserAlts =
      Number.isFinite(legacyTokens) && legacyTokens > 0
        ? legacyTokens / TOKENS_PER_ALT
        : 0;
  }
  dailyUserAlts = Math.round(Math.max(0, dailyUserAlts) * 10000) / 10000;
  return { enabled, dailyUserAlts };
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

  const limits = normalizeAiUsageLimits(academy?.aiUsageLimits);
  if (!limits.enabled || limits.dailyUserAlts <= 0) return;

  const limitTokens = altsToTokens(limits.dailyUserAlts);
  if (limitTokens <= 0) return;

  const { from, to } = getDayWindowUTC();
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
  const limits = normalizeAiUsageLimits(academy?.aiUsageLimits);
  const { from, to } = getDayWindowUTC();
  const { usedTokens, requests } = await sumUserTokens(
    academyId,
    user._id,
    from,
    to
  );
  const usedAlts = tokensToAlts(usedTokens);
  const limitAlts = limits.enabled ? limits.dailyUserAlts : null;
  const remainingAlts =
    limitAlts != null ? Math.max(0, Math.round((limitAlts - usedAlts) * 1e6) / 1e6) : null;

  return {
    period: "day",
    usedTokens,
    usedAlts,
    requests,
    limitEnabled: limits.enabled,
    limitAlts,
    remainingAlts,
    tokensPerAlt: TOKENS_PER_ALT,
    // 하위 호환 (구 클라이언트)
    limitTokens: limitAlts != null ? altsToTokens(limitAlts) : null,
    remainingTokens:
      limitAlts != null ? Math.max(0, altsToTokens(limitAlts) - usedTokens) : null,
  };
};
