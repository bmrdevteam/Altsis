/**
 * Four-field token counts shared by the agent loop and tool results.
 * Provider wire formats stay in providers/usage.js.
 * 원가에 쓰는 칸은 있을 때만 싣는다. Alt는 totalTokens로 센다.
 * - cachedTokens·cacheWriteTokens: 입력 중 제공자 캐시에서 읽은·캐시에 쓴 수(promptTokens 안에 듦)
 * - searchCount: 제공자 웹 검색 횟수, costUsd·costParts: 호출마다 계산한 원가의 합과 그 몫(utils/aiCost.js)
 */

const EXTRA_COUNTS = ["cachedTokens", "cacheWriteTokens", "searchCount"];

const extrasOf = (countOf) =>
  Object.fromEntries(EXTRA_COUNTS.map((key) => [key, Number(countOf(key)) || 0]).filter(([, n]) => n > 0));

const costField = ({ costUsd, costParts }) =>
  Number.isFinite(costUsd) ? { costUsd, ...(costParts ? { costParts } : {}) } : {};

const summedParts = (a = {}, b = {}) =>
  Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((key) => [key, (a[key] || 0) + (b[key] || 0)]));

/** 합칠 때 쓰는 원가. 아무것도 쓰지 않은 사용량은 0, 썼는데 원가를 모르면 null. */
const knownCost = (usage) => {
  if (Number.isFinite(usage.costUsd)) return usage.costUsd;
  return usage.totalTokens || usage.searchCount ? null : 0;
};

/** 어느 한쪽이라도 원가를 모르면 합을 싣지 않는다(일부만 더한 값을 전체 원가로 보지 않게). */
const summedCost = (a, b) => {
  if (!Number.isFinite(a.costUsd) && !Number.isFinite(b.costUsd)) return {};
  const [left, right] = [knownCost(a), knownCost(b)];
  if (left == null || right == null) return {};
  return costField({ costUsd: left + right, costParts: a.costParts || b.costParts ? summedParts(a.costParts, b.costParts) : null });
};

export const asUsage = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  return {
    promptTokens: Number(raw.promptTokens) || 0,
    candidatesTokens: Number(raw.candidatesTokens) || 0,
    thoughtsTokens: Number(raw.thoughtsTokens) || 0,
    totalTokens: Number(raw.totalTokens) || 0,
    ...extrasOf((key) => raw[key]),
    ...costField(raw),
  };
};

/** 화면으로 보내는 사용량. 원가는 소유자 보고서에만 쓰므로 뺀다. */
export const publicUsage = (usage) => {
  if (!usage) return usage;
  const { costUsd: _costUsd, costParts: _costParts, ...rest } = usage;
  return rest;
};

/** Add a usage object. A missing side leaves the other unchanged. */
export const addUsage = (current, raw) => {
  const next = asUsage(raw);
  if (!next) return current || null;
  const prev = asUsage(current);
  if (!prev) return next;
  return {
    promptTokens: prev.promptTokens + next.promptTokens,
    candidatesTokens: prev.candidatesTokens + next.candidatesTokens,
    thoughtsTokens: prev.thoughtsTokens + next.thoughtsTokens,
    totalTokens: prev.totalTokens + next.totalTokens,
    ...extrasOf((key) => (prev[key] || 0) + (next[key] || 0)),
    ...summedCost(prev, next),
  };
};
