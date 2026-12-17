/**
 * AI 사용 로그 헬퍼
 */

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
      cachedTokens: tokenUsage?.cachedTokens || 0,
      keySource,
    });
    // CTRL 월 사용량(과금·한도)은 소유자 기본 키로 쓴 토큰만 센다.
    if (success && tokenUsage?.totalTokens && keySource === "platform") {
      const { incrementTokenUsage } = await import("./academyStorage.js");
      await incrementTokenUsage(academyId, tokenUsage.totalTokens);
    }
  } catch (err) {
    // fire-and-forget: AI 응답은 막지 않되 기록 실패는 남긴다
    const { logger } = await import("../log/logger.js");
    logger.warn(`logAIUsage failed: ${err.message}`);
  }
};
