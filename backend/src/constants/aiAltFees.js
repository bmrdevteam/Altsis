/**
 * 토큰이 아니라 횟수로 값이 붙는 일의 Alt: 웹 검색 한 번, 그림 한 장.
 *
 * - 제공자가 받는 값(constants/aiPrices.js)을 1 Alt ≈ 1원으로 옮겨 둥글게 잡았다(2026-12-26, 1달러 약 1,460원).
 *   검색 0.01달러 → 15, Gemini 3 검색어 0.014달러 → 20, Gemini 2.x 0.035달러 → 50.
 *   그림은 한 변 1024·보통 품질 한 장: 0.0336달러 → 50, 0.067달러 → 100, 0.039달러 → 60, 0.053달러 → 80, 0.042달러 → 60.
 * - 검색은 읽고 쓴 토큰의 Alt에 더한다. 그림은 한 장 값에 토큰이 들어 있어 이 수만 센다.
 * - 고쳐도 이미 적은 기록(AIUsageLog.altTokens·feeTokens)은 바뀌지 않는다.
 */
import { TOKENS_PER_ALT } from "./aiAltRates.js";

const IMAGE_ALTS = Object.freeze({
  "gemini-3.1-flash-lite-image": 50,
  "gemini-3.1-flash-image": 100,
  "gemini-2.5-flash-image": 60,
  "gpt-image-2": 80,
  "gpt-image-1": 60,
});

/** 웹 검색 한 번의 Alt */
export const searchAltsOf = (provider, model = "") => {
  if (provider !== "gemini") return 15;
  return String(model).startsWith("gemini-2.") ? 50 : 20;
};

/** 그림 한 장의 Alt. 표에 없는 모델이면 null(토큰으로 센다). */
export const imageAltsOf = (model) => (Object.hasOwn(IMAGE_ALTS, String(model)) ? IMAGE_ALTS[model] : null);

/** 검색 횟수의 Alt를 토큰 단위로(AIUsageLog.altTokens와 같은 단위) */
export const searchFeeTokens = (provider, model, count) =>
  Math.max(0, Number(count) || 0) * searchAltsOf(provider, model) * TOKENS_PER_ALT;
