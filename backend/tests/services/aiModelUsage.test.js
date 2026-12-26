/** 모델별 사용량: 토큰 × 배수(그림·검색은 횟수 × 한 번 값) = Alt가 줄마다 맞고, 금액은 나가지 않는다 */
import { buildModelUsage, modelUsagePipeline } from "../../src/services/aiModelUsage.js";

const row = (model, rated, tokens, altTokens, extra = {}) => ({ _id: { provider: "anthropic", model, rated, ownKey: false, ...extra }, calls: 2, tokens, altTokens });

describe("모델별 사용량", () => {
  test("배수를 두기 전 기록은 1배 줄로 따로 두고, 배수가 1인 모델은 한 줄로 합친다", () => {
    const { models, ownKey } = buildModelUsage([
      row("claude-haiku-5-5", false, 10_000, 10_000),
      row("claude-haiku-5-5", true, 30_000, 30_000, { ownKey: true }),
      row("claude-sonnet-5-6", false, 20_000, 20_000),
      row("claude-sonnet-5-6", true, 10_000, 400_000),
    ]);
    expect(models.map(({ name, beforeRate, tokens, rate, alts, calls }) => [name, beforeRate, tokens, rate, alts, calls])).toEqual([
      ["Claude Sonnet 5.6", false, 10_000, 40, 40, 2],
      ["Claude Haiku 5.5", false, 40_000, 1, 4, 4],
      ["Claude Sonnet 5.6", true, 20_000, 1, 2, 2],
    ]);
    expect(ownKey).toBe(true);
  });

  test("달 중간에 배수가 바뀌었으면 기록에서 셈한 평균 배수를 쓴다", () => {
    const { models } = buildModelUsage([row("claude-sonnet-5-6", true, 20_000, 600_000)]);
    expect(models[0]).toMatchObject({ rate: 30, alts: 60 });
  });

  test("그림과 웹 검색은 횟수 × 한 번 값으로 따로 세고, 검색 몫은 모델 줄에서 뺀다", () => {
    const { models } = buildModelUsage([
      { ...row("claude-haiku-5-5", true, 20_000, 470_000), feeTokens: 450_000, searches: 3 },
      { ...row("gemini-3.1-flash-lite-image", true, 2_400, 1_000_000, { provider: "gemini", image: true }), feeTokens: 1_000_000 },
    ]);
    expect(models.map(({ kind, model, calls, rate, each, alts }) => ({ kind, model, calls, rate, each, alts }))).toEqual([
      { kind: "image", model: "gemini-3.1-flash-lite-image", calls: 2, rate: undefined, each: 50, alts: 100 },
      { kind: "search", model: "claude-haiku-5-5", calls: 3, rate: undefined, each: 15, alts: 45 },
      { kind: "model", model: "claude-haiku-5-5", calls: 2, rate: 1, each: undefined, alts: 2 },
    ]);
  });

  test("기록이 없거나 토큰이 0이어도 값이 깨지지 않는다", () => {
    expect(buildModelUsage([])).toEqual({ models: [], ownKey: false });
    expect(buildModelUsage([row("새-모델", true, 0, 0)]).models[0]).toMatchObject({ name: "새-모델", rate: 1, alts: 0 });
  });

  test("집계에 금액 칸이 없고 횟수만 세는 외부 MCP 기록은 뺀다", () => {
    const pipeline = modelUsagePipeline({ from: new Date(0), to: new Date(1) });
    expect(JSON.stringify(pipeline)).not.toMatch(/cost/i);
    expect(pipeline[0].$match.provider).toEqual({ $ne: "mcp" });
  });
});
