/**
 * 토큰 사용량 → 실제 원가(USD). 단가는 constants/aiPrices.js.
 *
 * 사용량 모양은 services/aiProviderUsage.js의 공통 모양이고, 원가에 쓰는 칸이 셋 더 있다.
 * - cacheWriteTokens: 입력 중 제공자 캐시에 쓴 토큰(promptTokens 안에 듦)
 * - searchCount: 제공자 웹 검색 횟수
 * - costUsd: 호출마다 계산한 원가의 합. 합친 호출 중 하나라도 단가를 모르면 싣지 않는다.
 * - costParts: costUsd를 나눈 몫 { input, cacheRead, cacheWrite, output, extra }. extra는 검색 횟수와 그림 장수 값이다.
 * 원가는 Alt·한도 계산에 쓰지 않는다. 그쪽은 totalTokens만 본다.
 */
import { AI_PRICES, searchFee } from "../constants/aiPrices.js";

const PER_TOKEN = 1 / 1_000_000;
const count = (n) => (Number(n) > 0 ? Number(n) : 0);

/** 「models/」 앞머리와 날짜 꼬리(-20251001, -2025-10-01)를 뗀 이름. */
const priceKey = (model) =>
  String(model || "").trim().toLowerCase().replace(/^models\//, "").replace(/-(\d{8}|\d{4}-\d{2}-\d{2})$/, "");

export const priceOfModel = (provider, model) => {
  const table = AI_PRICES[provider];
  const key = priceKey(model);
  return table && Object.hasOwn(table, key) ? table[key] : null;
};

/** 과금되는 출력. OpenAI·Anthropic은 추론이 출력에 이미 들어 있고, Gemini만 따로 준다. */
const billedOutput = (provider, usage) =>
  count(usage.candidatesTokens) + (provider === "gemini" ? count(usage.thoughtsTokens) : 0);

const NO_COST = Object.freeze({ input: 0, cacheRead: 0, cacheWrite: 0, output: 0, extra: 0 });

export const totalOfParts = (parts) => Object.values(parts).reduce((total, part) => total + part, 0);

/**
 * 한 번의 호출(또는 같은 모델 호출들의 합) 원가.
 * @param {{ provider: string, model: string, usage: object|null, images?: number, perCall?: boolean }} args
 *   perCall: usage가 요청 하나의 것인가. 합친 것이면 긴 입력 단가를 가릴 수 없어 기본 단가로 셈한다.
 * @returns {{ input: number, cacheRead: number, cacheWrite: number, output: number, extra: number }|null} 단가를 모르면 null
 */
export const costPartsOf = ({ provider, model, usage, images = 0, perCall = false }) => {
  if (!usage) return null;
  const input = count(usage.promptTokens);
  const output = billedOutput(provider, usage);
  const searches = count(usage.searchCount);
  if (!input && !output && !searches && !images) return { ...NO_COST };
  const base = priceOfModel(provider, model);
  if (!base) return null;
  const price = perCall && base.long && input > base.long.over ? base.long : base;
  const written = Math.min(count(usage.cacheWriteTokens), input);
  const read = Math.min(count(usage.cachedTokens), input - written);
  const fee = searches ? searchFee(provider, priceKey(model)) : 0;
  if (fee == null) return null;
  return {
    input: (input - written - read) * price.input * PER_TOKEN,
    cacheRead: read * (price.cacheRead ?? price.input) * PER_TOKEN,
    cacheWrite: written * (price.cacheWrite ?? price.input) * PER_TOKEN,
    output: output * price.output * PER_TOKEN,
    extra: searches * fee + count(images) * (price.perImage ?? 0),
  };
};

/** costPartsOf의 합. 단가를 모르면 null */
export const costOfUsage = (args) => {
  const parts = costPartsOf(args);
  return parts && totalOfParts(parts);
};

/** 요청 하나의 사용량에 그 요청의 원가를 붙인다. 단가를 모르면 받은 그대로 돌려준다. */
export const withCallCost = (usage, { provider, model, images = 0 }) => {
  const costParts = costPartsOf({ provider, model, usage, images, perCall: true });
  return costParts ? { ...usage, costUsd: totalOfParts(costParts), costParts } : usage;
};
