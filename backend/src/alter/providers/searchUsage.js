/**
 * 웹 검색 응답의 사용량. 토큰 말고 검색 횟수마다 따로 값이 붙으므로 횟수를 세어 원가에 넣는다.
 */
import { withCallCost } from "../../utils/aiCost.js";
import { normalizeUsage } from "./usage.js";

const OPENAI_SEARCH = "web_search_call";

const COUNTERS = {
  // 페이지 열기(open_page)·쪽 안 찾기는 값이 없다. 종류가 없는 옛 응답은 검색으로 본다.
  openai: (json) =>
    (Array.isArray(json?.output) ? json.output : []).filter(
      (item) => item?.type === OPENAI_SEARCH && (item.action?.type ?? "search") === "search"
    ).length,
  anthropic: (json) => Number(json?.usage?.server_tool_use?.web_search_requests) || 0,
  // Gemini 3부터는 검색어마다, 2.x는 요청마다 값이 붙는다.
  gemini: (json, model) => {
    const queries = json?.candidates?.[0]?.groundingMetadata?.webSearchQueries;
    const count = Array.isArray(queries) ? queries.length : 0;
    return model.startsWith("gemini-2.") ? Math.min(count, 1) : count;
  },
};

/** @param {"openai"|"anthropic"|"gemini"} provider @param {string} model 실제로 부른 모델 @param {object} json 응답 본문 */
export const searchUsage = (provider, model, json) => {
  const usage = normalizeUsage(provider === "gemini" ? json?.usageMetadata : json?.usage);
  if (!usage) return null;
  const searchCount = COUNTERS[provider](json, model);
  return withCallCost({ ...usage, ...(searchCount ? { searchCount } : {}) }, { provider, model });
};
