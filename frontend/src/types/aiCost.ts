/** 소유자용 AI 원가 보고서(GET academies/:academyId/ai/cost). 금액은 모두 USD. */
export type TAiCostAmounts = {
  calls: number;
  totalTokens: number;
  totalAlts: number;
  /** 사용량을 받지 못한 요청 수(원가를 알 수 없음) */
  noUsageCalls: number;
  /** 요청마다 계산해 적은 원가 */
  measuredUsd: number;
  /** 기록의 토큰 합으로 환산한 원가 */
  estimatedUsd: number;
  costUsd: number;
  /** costUsd를 나눈 몫. extraUsd는 웹 검색 횟수와 그림 장수 값 */
  inputUsd: number;
  cacheReadUsd: number;
  cacheWriteUsd: number;
  outputUsd: number;
  extraUsd: number;
  /** 단가를 몰라 costUsd에 들지 않은 몫 */
  unpricedCalls: number;
  unpricedTokens: number;
};

export type TAiCostReport = {
  /** 한국 시간 YYYY-MM */
  month: string;
  priceVersion: string;
  total: TAiCostAmounts;
  byKeySource: Array<TAiCostAmounts & { keySource: "platform" | "academy" | "unknown" }>;
  byFeature: Array<TAiCostAmounts & { feature: string; label: string }>;
  byUser: Array<TAiCostAmounts & { user: string; userId: string; userName: string }>;
  byModel: Array<TAiCostAmounts & { provider: string; model: string }>;
};
