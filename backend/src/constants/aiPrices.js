/**
 * AI 제공자 공개 단가표(USD, 100만 토큰당, 일반 처리 기준). 원가 계산은 utils/aiCost.js가 한다.
 *
 * - input: 캐시 밖 입력, cacheRead: 캐시 읽기, cacheWrite: 캐시 쓰기, output: 출력(추론 토큰 포함).
 * - long: 한 번의 요청 입력이 over를 넘으면 그 요청 전체에 쓰는 단가.
 * - perImage: 그림 한 장 값. 이 모델의 출력 토큰은 따로 셈하지 않는다.
 * - 공식 값을 확인하지 못한 모델은 넣지 않는다. 표에 없으면 「단가 없음」으로 남고, 나중에 넣으면 보고서가 그 기록도 환산한다.
 * - 단가를 고치면 AI_PRICE_VERSION도 고친다. 이미 원가를 적은 기록은 바뀌지 않는다.
 *
 * 출처(2026-12-26 확인)
 * - Anthropic: platform.claude.com/docs/en/about-claude/pricing
 * - OpenAI: developers.openai.com/api/docs/pricing
 * - Gemini: ai.google.dev/gemini-api/docs/pricing
 */
export const AI_PRICE_VERSION = "2026-12-26";

/** Anthropic 캐시 쓰기는 5분 유지 기준 입력의 1.25배(services/anthropicCache.js가 5분만 쓴다). */
const claude = (input, output, cacheRead = input * 0.1) => ({ input, output, cacheRead, cacheWrite: input * 1.25 });

export const AI_PRICES = Object.freeze({
  anthropic: {
    "claude-haiku-5-5": { ...claude(0.1, 0.5), long: { over: 100_000, ...claude(0.5, 2.5) } },
    "claude-haiku-4-5": claude(1, 5),
    "claude-sonnet-5-6": claude(2, 10, 0.1),
    "claude-sonnet-5-5": claude(2, 10, 0.1),
    "claude-sonnet-5": claude(2, 10),
    "claude-sonnet-4-6": claude(3, 15),
    "claude-opus-5-6": claude(4, 20, 0.2),
    "claude-opus-5-5": claude(4, 20, 0.2),
    "claude-opus-5": claude(5, 25),
    "claude-opus-4-8": claude(5, 25),
    "claude-opus-4-7": claude(5, 25),
    "claude-opus-4-6": claude(5, 25),
  },
  openai: {
    "gpt-6-luna": {
      input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5,
      long: { over: 272_000, input: 0.2, cacheRead: 0.02, cacheWrite: 0.25, output: 0.75 },
    },
    // 긴 입력 단가는 가격표 값이고, 경계(272K)는 gpt-6-luna 문서의 값을 같이 쓴다.
    "gpt-5.6-luna": {
      input: 0.2, cacheRead: 0.02, cacheWrite: 0.25, output: 1.2,
      long: { over: 272_000, input: 0.4, cacheRead: 0.04, cacheWrite: 0.5, output: 1.8 },
    },
    "gpt-4o": { input: 2.5, cacheRead: 1.25, output: 10 },
    // 캐시 읽기 단가를 확인하지 못해 입력 단가로 셈한다(실제보다 크게 나올 수 있다).
    "gpt-4o-mini": { input: 0.15, output: 0.6 },
    // 글로만 그리므로 입력은 글 단가, 출력은 그림 단가다.
    "gpt-image-2": { input: 5, cacheRead: 1.25, output: 30 },
  },
  gemini: {
    "gemini-3.5-flash-lite": { input: 0.3, cacheRead: 0.03, output: 2.5 },
    "gemini-2.5-flash": { input: 0.3, output: 2.5 },
    "gemini-2.5-flash-lite": { input: 0.1, output: 0.4 },
    // 그림 값은 가격표의 1K 한 장 값이다. 입력(그림 설명)은 몇십 토큰이라 거의 0이다.
    "gemini-3.1-flash-lite-image": { input: 0.25, output: 0, perImage: 0.0336 },
    "gemini-3.1-flash-image": { input: 0.5, output: 0, perImage: 0.067 },
    "gemini-2.5-flash-image": { input: 0.3, output: 0, perImage: 0.039 },
  },
});

/** 웹 검색 한 번 값(USD). Gemini의 월 무료 몫은 빼지 않는다(그래서 실제보다 크게 나올 수 있다). */
export const searchFee = (provider, model = "") => {
  if (provider === "anthropic" || provider === "openai") return 0.01;
  if (provider === "gemini") return model.startsWith("gemini-2.") ? 0.035 : 0.014;
  return null;
};
