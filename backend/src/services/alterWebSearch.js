/**
 * Live web search and its usage log. The provider call stays in alter/providers.
 * 횟수 상한은 없다(2026-12-28 사용자 결정). 쓴 토큰이 사용 기록에 남아 Alt 한도(aiUsageQuota.js)로만 묶인다.
 * Scripted results are not logged, so a demo key does not spend Alt.
 */

import { runProviderWebSearch } from "../alter/providers/webSearch.js";
import { WEB_SEARCH_FEATURE } from "../constants/aiUsageFeatures.js";
import { logAIUsage } from "./aiUsage.js";

export { WEB_SEARCH_FEATURE };

export const runAlterWebSearch = async ({ ctx = {}, query, limit } = {}) => {
  const user = ctx.user || {};
  const academyId = ctx.academyId;
  const result = await runProviderWebSearch({
    provider: ctx.academy?.aiProvider,
    apiKey: ctx.academy?.aiApiKey,
    model: ctx.academy?.aiModel,
    query,
    limit,
    fetchImpl: ctx.fetchWeb,
  });
  if (
    !result?.scripted &&
    result?.usage &&
    academyId &&
    user._id &&
    user.userId &&
    user.userName
  ) {
    await logAIUsage(academyId, {
      user,
      provider: ctx.academy?.aiProvider || "unknown",
      model: ctx.academy?.aiModel || "unknown",
      feature: WEB_SEARCH_FEATURE,
      success: result.ok === true,
      errorCode: result.ok ? undefined : result.error,
      tokenUsage: result.usage,
    });
  }
  return result;
};
