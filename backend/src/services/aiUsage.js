/**
 * AI 사용 로그 헬퍼
 */
import { altTokensOf } from "../constants/aiAltRates.js";
import { AI_PRICE_VERSION } from "../constants/aiPrices.js";
import { costPartsOf, totalOfParts } from "../utils/aiCost.js";

/**
 * 기록에 남길 원가. 요청마다 붙은 원가가 있으면 그것, 없으면 토큰 합으로 계산한다.
 * @returns {{ costUsd?: number, costParts?: object, costBasis: "call"|"tokens"|"unpriced", priceVersion: string }}
 */
export const usageCost = ({ provider, model, tokenUsage }) => {
  const priceVersion = AI_PRICE_VERSION;
  if (Number.isFinite(tokenUsage?.costUsd)) {
    return { costUsd: tokenUsage.costUsd, costParts: tokenUsage.costParts, costBasis: "call", priceVersion };
  }
  const costParts = costPartsOf({ provider, model, usage: tokenUsage || {} });
  if (!costParts) return { costBasis: "unpriced", priceVersion };
  return { costUsd: totalOfParts(costParts), costParts, costBasis: "tokens", priceVersion };
};

/**
 * @param {string} academyId
 * @param {Object} params
 * @param {Object} params.user
 * @param {string} params.provider
 * @param {string} params.model
 * @param {string} params.feature - syllabus | chat | test
 * @param {boolean} params.success
 * @param {string} [params.errorCode]
 * @param {Object|null} [params.tokenUsage]
 */
export const logAIUsage = async (
  academyId,
  { user, provider, model, feature, success, errorCode, tokenUsage }
) => {
  try {
    const { AIUsageLog } = await import("../models/index.js");
    const { getAcademyAiKeySource } = await import("./aiCredentials.js");
    const altTokens = altTokensOf(model, tokenUsage?.totalTokens);
    const keySource = await getAcademyAiKeySource(academyId);
    await AIUsageLog(academyId).create({
      user: user._id,
      userId: user.userId,
      userName: user.userName,
      provider: provider || "unknown",
      model: model || "unknown",
      feature: feature || "unknown",
      success: !!success,
      errorCode: errorCode || undefined,
      promptTokens: tokenUsage?.promptTokens || 0,
      candidatesTokens: tokenUsage?.candidatesTokens || 0,
      thoughtsTokens: tokenUsage?.thoughtsTokens || 0,
      totalTokens: tokenUsage?.totalTokens || 0,
      altTokens,
      cachedTokens: tokenUsage?.cachedTokens || 0,
      cacheWriteTokens: tokenUsage?.cacheWriteTokens || 0,
      searchCount: tokenUsage?.searchCount || 0,
      ...usageCost({ provider, model, tokenUsage }),
      keySource,
    });
    // CTRL 월 사용량(과금·한도)은 소유자 기본 키로 쓴 만큼만, 모델 배수를 곱해 센다.
    if (success && altTokens && keySource === "platform") {
      const { incrementTokenUsage } = await import("./academyStorage.js");
      await incrementTokenUsage(academyId, altTokens);
    }
  } catch (err) {
    // fire-and-forget: AI 응답은 막지 않되 기록 실패는 남긴다
    const { logger } = await import("../log/logger.js");
    logger.warn(`logAIUsage failed: ${err.message}`);
  }
};
