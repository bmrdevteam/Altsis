/**
 * 제공자 응답의 토큰 수 → 공통 모양(promptTokens·candidatesTokens·thoughtsTokens·totalTokens, 있으면 cachedTokens·cacheWriteTokens).
 * aiProvider.js(HTTP 호출)에서 나눴다. 캐시 읽기·쓰기 수는 입력에 이미 든 수라 totalTokens(Alt)는 바뀌지 않는다.
 */

/** 입력 중 제공자 캐시에서 읽은 토큰(입력에 이미 들어 있는 수). 0이면 칸을 두지 않아 예전 모양을 지킨다. */
const cachedOf = (n) => (Number(n) > 0 ? { cachedTokens: Number(n) } : {});
/** 입력 중 제공자 캐시에 쓴 토큰. 단가가 달라 원가 계산에만 쓴다. */
const writtenOf = (n) => (Number(n) > 0 ? { cacheWriteTokens: Number(n) } : {});

export const openaiUsage = (usage) => {
  if (!usage) return null;
  return {
    promptTokens: usage.prompt_tokens || 0,
    candidatesTokens: usage.completion_tokens || 0,
    thoughtsTokens: usage.completion_tokens_details?.reasoning_tokens || 0,
    totalTokens: usage.total_tokens || 0,
    ...cachedOf(usage.prompt_tokens_details?.cached_tokens),
    ...writtenOf(usage.prompt_tokens_details?.cache_write_tokens),
  };
};

export const anthropicUsage = (usage) => {
  if (!usage) return null;
  // input_tokens는 캐시 밖 나머지만이다. 다른 공급자처럼 입력 전체(캐시 읽기·쓰기 포함)를 센다(Alt·한도가 캐시로 줄지 않게).
  const promptTokens = (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0);
  const candidatesTokens = usage.output_tokens || 0;
  return {
    promptTokens,
    candidatesTokens,
    thoughtsTokens: 0,
    totalTokens: promptTokens + candidatesTokens,
    ...cachedOf(usage.cache_read_input_tokens),
    ...writtenOf(usage.cache_creation_input_tokens),
  };
};

export const geminiUsage = (usageMetadata) => {
  if (!usageMetadata) return null;
  return {
    promptTokens: usageMetadata.promptTokenCount || 0,
    candidatesTokens: usageMetadata.candidatesTokenCount || 0,
    thoughtsTokens: usageMetadata.thoughtsTokenCount || 0,
    totalTokens: usageMetadata.totalTokenCount || 0,
    ...cachedOf(usageMetadata.cachedContentTokenCount),
  };
};
