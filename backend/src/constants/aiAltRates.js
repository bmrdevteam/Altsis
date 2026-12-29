/**
 * Alt 환산표. 기본 모델 10,000 토큰이 1 Alt이고, 다른 모델은 정해 둔 배수로 센다.
 *
 * - 배수는 서비스 요금 기준이다. 제공자 단가(constants/aiPrices.js)가 조금 바뀐다고 따라 바뀌지 않는다.
 * - 어느 모델을 써도 10,000 Alt의 AI 비용이 약 10,000원이 되게 2026년 12월 사용 기록으로 맞췄다.
 * - Sonnet 배수는 요청 1건으로 잡은 임시 값이다. 상위 모델 작업을 켜기 전에 다시 잰다.
 * - 표에 없는 모델은 1배(배수를 두기 전과 같다)로 센다.
 * - 배수를 고쳐도 이미 적은 기록(AIUsageLog.altTokens)은 바뀌지 않는다.
 */

/** 기본 모델 기준 1 Alt의 토큰 수 */
export const TOKENS_PER_ALT = 10_000;

export const ALT_RATES = Object.freeze({
  "claude-haiku-5-5": 1,
  "gpt-6-luna": 1.3,
  "gemini-3.5-flash-lite": 4,
  "claude-sonnet-5-5": 40,
  "claude-sonnet-5-6": 40,
});

/** @param {string} [model] @returns {number} */
export const altRateOf = (model) => (Object.hasOwn(ALT_RATES, String(model)) ? ALT_RATES[model] : 1);

/**
 * 배수를 곱한 토큰. 한도와 CTRL 사용량은 이 수로 센다(TOKENS_PER_ALT로 나누면 Alt).
 * @param {string} model
 * @param {number} tokens
 */
export const altTokensOf = (model, tokens) => Math.round(Math.max(0, Number(tokens) || 0) * altRateOf(model));

/** 기록 한 줄의 배수를 곱한 토큰. 배수를 두기 전 기록에는 altTokens가 없어 토큰 수 그대로 읽는다. */
export const loggedAltTokens = (log) => log?.altTokens ?? (log?.totalTokens || 0);

/** 같은 규칙의 집계식 */
export const LOGGED_ALT_TOKENS = Object.freeze({ $ifNull: ["$altTokens", "$totalTokens"] });
