/**
 * One usage shape for every provider. Cost views read these four counts.
 * @param {object|null|undefined} usage
 * @returns {{ promptTokens: number, candidatesTokens: number, thoughtsTokens: number, totalTokens: number, cachedTokens?: number, cacheWriteTokens?: number, searchCount?: number, costUsd?: number, costParts?: object } | null}
 */
export const normalizeUsage = (usage) => {
  if (!usage || typeof usage !== "object") return null;
  // Anthropic input_tokens는 캐시 밖 나머지만이라 캐시 읽기·쓰기를 더해 입력 전체로 센다.
  const anthropicCached = usage.promptTokens == null && usage.prompt_tokens == null && usage.input_tokens != null
    ? Number(usage.cache_read_input_tokens || 0) + Number(usage.cache_creation_input_tokens || 0) : 0;
  const promptTokens = Number(
    usage.promptTokens ?? usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokenCount ?? 0
  ) + anthropicCached;
  const candidatesTokens = Number(
    usage.candidatesTokens ??
      usage.completion_tokens ??
      usage.output_tokens ??
      usage.candidatesTokenCount ??
      0
  );
  const thoughtsTokens = Number(
    usage.thoughtsTokens ??
      usage.completion_tokens_details?.reasoning_tokens ??
      usage.thoughtsTokenCount ??
      0
  );
  // 입력 중 제공자 캐시에서 읽은 토큰(Gemini 묵시적 캐시·OpenAI 자동 캐시·Anthropic 캐시 읽기). promptTokens 안에 든 수다.
  const cachedTokens = Number(
    usage.cachedTokens ??
      usage.cachedContentTokenCount ??
      usage.prompt_tokens_details?.cached_tokens ??
      usage.input_tokens_details?.cached_tokens ??
      usage.cache_read_input_tokens ??
      0
  );
  // 입력 중 제공자 캐시에 쓴 토큰. 역시 promptTokens 안에 든 수이고 원가에만 쓴다.
  const cacheWriteTokens = Number(
    usage.cacheWriteTokens ??
      usage.prompt_tokens_details?.cache_write_tokens ??
      usage.input_tokens_details?.cache_write_tokens ??
      usage.cache_creation_input_tokens ??
      0
  );
  const explicitTotal =
    usage.totalTokens ?? usage.total_tokens ?? usage.totalTokenCount;
  const totalTokens =
    explicitTotal == null ? promptTokens + candidatesTokens : Number(explicitTotal);
  return {
    promptTokens: Number.isFinite(promptTokens) ? promptTokens : 0,
    candidatesTokens: Number.isFinite(candidatesTokens) ? candidatesTokens : 0,
    thoughtsTokens: Number.isFinite(thoughtsTokens) ? thoughtsTokens : 0,
    totalTokens: Number.isFinite(totalTokens) ? totalTokens : 0,
    ...(Number.isFinite(cachedTokens) && cachedTokens > 0 ? { cachedTokens } : {}),
    ...(Number.isFinite(cacheWriteTokens) && cacheWriteTokens > 0 ? { cacheWriteTokens } : {}),
    ...(Number(usage.searchCount) > 0 ? { searchCount: Number(usage.searchCount) } : {}),
    ...(Number.isFinite(usage.costUsd) ? { costUsd: usage.costUsd } : {}),
    ...(usage.costParts ? { costParts: usage.costParts } : {}),
  };
};

/** @param {unknown} raw @param {object[]} [toolCalls] */
export const normalizeFinish = (raw, toolCalls = []) => {
  const value = String(raw || "").trim().toLowerCase();
  if (value === "length" || value === "max_tokens") return "length";
  if (value === "tool_calls" || value === "tool_use") return "tool_calls";
  if (Array.isArray(toolCalls) && toolCalls.length) return "tool_calls";
  return "stop";
};

/** @param {unknown} raw */
export const parseArguments = (raw) => {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
  if (typeof raw !== "string") return {};
  try {
    const value = JSON.parse(raw);
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch (_) {}
  return {};
};

/** @param {object[]} calls */
export const normalizeToolCalls = (calls) =>
  (Array.isArray(calls) ? calls : [])
    .map((call, index) => ({
      id: String(call?.id || `call_${index}`),
      name: String(call?.name || call?.function?.name || "").trim(),
      arguments: parseArguments(call?.arguments ?? call?.function?.arguments ?? call?.input),
      // Gemini 3 함수 호출의 thoughtSignature. 다음 요청에 그대로 돌려줘야 한다.
      ...(call?.signature ? { signature: String(call.signature) } : {}),
    }))
    .filter((call) => call.name);
