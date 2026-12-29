/**
 * AI 원가 계산과 기록 칸. 원가는 Alt(totalTokens)와 따로 가고, 모르는 단가는 지어내지 않는다.
 */
import { costOfUsage, priceOfModel, withCallCost } from "../../src/utils/aiCost.js";
import { usageCost } from "../../src/services/aiUsage.js";
import { anthropicUsage, openaiUsage } from "../../src/services/aiProviderUsage.js";
import { responsesUsage } from "../../src/services/openaiResponses.js";
import { mergeTokenUsage } from "../../src/services/aiDrafts/kernel/generation.js";
import { addUsage, publicUsage } from "../../src/alter/core/usage.js";
import { normalizeUsage } from "../../src/alter/providers/usage.js";
import { searchUsage } from "../../src/alter/providers/searchUsage.js";
import { generateTextStream } from "../../src/services/aiProvider.js";

const M = 1_000_000;

describe("costOfUsage", () => {
  test("같은 토큰이라도 모델 단가만큼 원가가 다르다", () => {
    const usage = { promptTokens: 15000, candidatesTokens: 6000, totalTokens: 21000 };
    expect(costOfUsage({ provider: "anthropic", model: "claude-haiku-5-5", usage })).toBeCloseTo(0.0045, 10);
    expect(costOfUsage({ provider: "anthropic", model: "claude-sonnet-5-6", usage })).toBeCloseTo(0.09, 10);
  });

  test("캐시 읽기·쓰기는 입력에서 빼고 각자 단가로 센다", () => {
    const usage = { promptTokens: M, cachedTokens: 0.6 * M, cacheWriteTokens: 0.2 * M, candidatesTokens: 0, totalTokens: M };
    expect(costOfUsage({ provider: "anthropic", model: "claude-sonnet-5-6", usage })).toBeCloseTo(0.2 * 2 + 0.6 * 0.1 + 0.2 * 2.5, 10);
  });

  test("추론 토큰: OpenAI는 출력에 이미 들어 있어 더하지 않고, Gemini는 더한다", () => {
    const usage = { promptTokens: 0, candidatesTokens: M, thoughtsTokens: M, totalTokens: M };
    expect(costOfUsage({ provider: "openai", model: "gpt-6-luna", usage })).toBeCloseTo(0.5, 10);
    expect(costOfUsage({ provider: "gemini", model: "gemini-3.5-flash-lite", usage })).toBeCloseTo(5, 10);
  });

  test("긴 입력 단가는 요청 하나일 때만, 경계를 넘을 때만 쓴다", () => {
    const cost = (promptTokens, perCall) =>
      costOfUsage({ provider: "anthropic", model: "claude-haiku-5-5", usage: { promptTokens, totalTokens: promptTokens }, perCall });
    expect(cost(100_000, true)).toBeCloseTo(0.01, 10);
    expect(cost(200_000, true)).toBeCloseTo(0.1, 10);
    expect(cost(200_000, false)).toBeCloseTo(0.02, 10);
  });

  test("단가표에 없는 모델은 null, 쓴 것이 없으면 0", () => {
    expect(costOfUsage({ provider: "openai", model: "gpt-unknown", usage: { promptTokens: 1, totalTokens: 1 } })).toBeNull();
    expect(costOfUsage({ provider: "openai", model: "constructor", usage: { promptTokens: 1, totalTokens: 1 } })).toBeNull();
    expect(costOfUsage({ provider: "openai", model: "gpt-unknown", usage: { promptTokens: 0, totalTokens: 0 } })).toBe(0);
    expect(costOfUsage({ provider: "openai", model: "gpt-6-luna", usage: null })).toBeNull();
  });

  test("날짜 꼬리와 models/ 머리는 떼고 찾는다", () => {
    expect(priceOfModel("anthropic", "claude-haiku-4-5-20251001").input).toBe(1);
    expect(priceOfModel("gemini", "models/gemini-2.5-flash").input).toBe(0.3);
  });
});

describe("사용량 칸", () => {
  test("캐시 쓰기 토큰을 제공자마다 읽고, 총 토큰은 그대로다", () => {
    expect(anthropicUsage({ input_tokens: 10, cache_creation_input_tokens: 30, output_tokens: 5 })).toMatchObject({ cacheWriteTokens: 30, totalTokens: 45 });
    expect(openaiUsage({ prompt_tokens: 40, total_tokens: 40, prompt_tokens_details: { cache_write_tokens: 30 } })).toMatchObject({ cacheWriteTokens: 30, totalTokens: 40 });
    expect(responsesUsage({ input_tokens: 40, output_tokens: 0, input_tokens_details: { cache_write_tokens: 30 } })).toMatchObject({ cacheWriteTokens: 30, totalTokens: 40 });
    expect(normalizeUsage({ input_tokens: 10, cache_creation_input_tokens: 30, output_tokens: 5 })).toMatchObject({ promptTokens: 40, cacheWriteTokens: 30 });
    expect(normalizeUsage({ promptTokens: 1, totalTokens: 1, costUsd: 0.5, searchCount: 2 })).toMatchObject({ costUsd: 0.5, searchCount: 2 });
  });

  test("합칠 때 원가를 더하고, 한쪽이라도 모르면 싣지 않는다", () => {
    const known = { promptTokens: 1, candidatesTokens: 1, thoughtsTokens: 0, totalTokens: 2, cachedTokens: 1, costUsd: 0.1 };
    const unknown = { promptTokens: 1, candidatesTokens: 1, thoughtsTokens: 0, totalTokens: 2 };
    expect(addUsage(known, known)).toMatchObject({ totalTokens: 4, cachedTokens: 2, costUsd: 0.2 });
    expect(addUsage(known, unknown)).not.toHaveProperty("costUsd");
    expect(addUsage(addUsage(known, unknown), known)).not.toHaveProperty("costUsd");
    expect(mergeTokenUsage(known, known)).toMatchObject({ totalTokens: 4, cachedTokens: 2, costUsd: 0.2 });
    expect(mergeTokenUsage(known, null)).toBe(known);
    expect(mergeTokenUsage(null, null)).toBeNull();
  });

  test("나눈 몫도 요청마다 더해 그대로 남긴다", () => {
    const call = withCallCost({ promptTokens: 1000, cachedTokens: 800, candidatesTokens: 50, totalTokens: 1050 }, { provider: "anthropic", model: "claude-sonnet-5-6" });
    const two = addUsage(normalizeUsage(call), call);
    const logged = usageCost({ provider: "anthropic", model: "claude-sonnet-5-6", tokenUsage: two });
    expect(logged.costParts.input).toBeCloseTo((2 * 200 * 2) / M, 12);
    expect(logged.costParts.cacheRead).toBeCloseTo((2 * 800 * 0.1) / M, 12);
    expect(logged.costParts.output).toBeCloseTo((2 * 50 * 10) / M, 12);
    expect(Object.values(logged.costParts).reduce((a, b) => a + b, 0)).toBeCloseTo(logged.costUsd, 12);
  });

  test("화면으로 보내는 사용량에는 원가가 없다", () => {
    expect(publicUsage({ totalTokens: 2, costUsd: 0.1, costParts: { input: 0.1 } })).toEqual({ totalTokens: 2 });
    expect(publicUsage(null)).toBeNull();
  });

  test("기록: 요청마다 계산한 원가, 토큰 합 원가, 단가 없음을 가린다", () => {
    const usage = { promptTokens: 15000, candidatesTokens: 6000, totalTokens: 21000 };
    expect(usageCost({ provider: "anthropic", model: "x", tokenUsage: { ...usage, costUsd: 0.3 } })).toMatchObject({ costUsd: 0.3, costBasis: "call" });
    expect(usageCost({ provider: "anthropic", model: "claude-haiku-5-5", tokenUsage: usage })).toMatchObject({ costBasis: "tokens" });
    const unpriced = usageCost({ provider: "gemini", model: "x", tokenUsage: usage });
    expect(unpriced.costBasis).toBe("unpriced");
    expect(unpriced).not.toHaveProperty("costUsd");
    expect(usageCost({ provider: "openai", model: "x" })).toMatchObject({ costUsd: 0 });
  });
});

describe("웹 검색 값", () => {
  test("Anthropic 검색 횟수와 토큰을 함께 센다", () => {
    const usage = searchUsage("anthropic", "claude-haiku-5-5", { usage: { input_tokens: 1000, output_tokens: 0, server_tool_use: { web_search_requests: 1 } } });
    expect(usage.searchCount).toBe(1);
    expect(usage.costUsd).toBeCloseTo(0.0101, 10);
  });

  test("OpenAI는 검색만 세고 페이지 열기는 세지 않는다", () => {
    const output = [
      { type: "web_search_call", action: { type: "search" } },
      { type: "web_search_call", action: { type: "open_page" } },
      { type: "message" },
    ];
    expect(searchUsage("openai", "gpt-6-luna", { usage: { input_tokens: 1, output_tokens: 1 }, output }).searchCount).toBe(1);
  });

  test("Gemini 3은 검색어마다, 2.x는 요청마다 센다", () => {
    const json = { usageMetadata: { promptTokenCount: 1, totalTokenCount: 1 }, candidates: [{ groundingMetadata: { webSearchQueries: ["a", "b"] } }] };
    expect(searchUsage("gemini", "gemini-3.5-flash-lite", json).searchCount).toBe(2);
    expect(searchUsage("gemini", "gemini-2.5-flash", json).searchCount).toBe(1);
  });
});

test("그림은 장마다 값이 붙는 모델이면 한 장 값을 더한다", () => {
  const usage = withCallCost({ promptTokens: 0, candidatesTokens: 1290, totalTokens: 1290 }, { provider: "gemini", model: "gemini-2.5-flash-image", images: 1 });
  expect(usage.costUsd).toBeCloseTo(0.039, 10);
});

test("Anthropic 스트림도 캐시 읽기·쓰기와 원가를 남기고, 총 토큰은 전과 같다", async () => {
  const events = [
    { type: "message_start", message: { usage: { input_tokens: 100, cache_read_input_tokens: 800, cache_creation_input_tokens: 100, output_tokens: 1 } } },
    { type: "content_block_delta", delta: { type: "text_delta", text: "안녕" } },
    { type: "message_delta", usage: { output_tokens: 50 } },
  ];
  const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
  const spy = jest.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(body, { status: 200 }));
  try {
    const { text, tokenUsage } = await generateTextStream(
      { provider: "anthropic", apiKey: "k", model: "claude-sonnet-5-6", messages: [{ role: "user", content: "hi" }] },
      () => {}
    );
    expect(text).toBe("안녕");
    expect(tokenUsage).toMatchObject({ promptTokens: 1000, candidatesTokens: 50, totalTokens: 1050, cachedTokens: 800, cacheWriteTokens: 100 });
    expect(tokenUsage.costUsd).toBeCloseTo((100 * 2 + 800 * 0.1 + 100 * 2.5 + 50 * 10) / M, 12);
  } finally {
    spy.mockRestore();
  }
});
