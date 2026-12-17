import { normalizeUsage } from "../../src/alter/providers/usage.js";
import { addUsage } from "../../src/alter/core/usage.js";
import { createTurnCost } from "../../src/alter/agent/turnCost.js";
import { geminiUsage, openaiUsage, anthropicUsage } from "../../src/services/aiProviderUsage.js";

describe("provider cache reads are counted beside the four totals", () => {
  test("each provider's cache-read field becomes cachedTokens, and Alt totals stay the same", () => {
    expect(geminiUsage({ promptTokenCount: 13000, candidatesTokenCount: 50, totalTokenCount: 13050, cachedContentTokenCount: 12000 })).toEqual({
      promptTokens: 13000,
      candidatesTokens: 50,
      thoughtsTokens: 0,
      totalTokens: 13050,
      cachedTokens: 12000,
    });
    expect(openaiUsage({ prompt_tokens: 100, completion_tokens: 5, total_tokens: 105, prompt_tokens_details: { cached_tokens: 64 } }).cachedTokens).toBe(64);
    expect(anthropicUsage({ input_tokens: 100, output_tokens: 5, cache_read_input_tokens: 80 }).cachedTokens).toBe(80);
    // 캐시가 없으면 예전 네 칸 그대로다.
    expect(geminiUsage({ promptTokenCount: 10, candidatesTokenCount: 1, totalTokenCount: 11 })).not.toHaveProperty("cachedTokens");
    expect(normalizeUsage({ promptTokens: 13000, candidatesTokens: 50, totalTokens: 13050, cachedTokens: 12000 }).cachedTokens).toBe(12000);
  });

  test("turn sums and cost rows keep the cached share", () => {
    const sum = addUsage(addUsage(null, { promptTokens: 13000, totalTokens: 13050, candidatesTokens: 50 }), {
      promptTokens: 14000,
      candidatesTokens: 300,
      totalTokens: 14300,
      cachedTokens: 12900,
    });
    expect(sum.totalTokens).toBe(27350);
    expect(sum.cachedTokens).toBe(12900);
    const cost = createTurnCost({ active: () => "loop" });
    const turn = { systemInstruction: "지시문", tools: Array.from({ length: 38 }, () => ({})), messages: [] };
    const chars = { sys: 3, tools: JSON.stringify(turn.tools).length, msgs: 2 };
    cost.add({ promptTokens: 13000, candidatesTokens: 50, totalTokens: 13050 }, turn);
    cost.add({ promptTokens: 14000, candidatesTokens: 300, totalTokens: 14300, cachedTokens: 12900 }, turn);
    expect(cost.rows()).toEqual([
      { stage: "loop", in: 13000, out: 50, tools: 38, chars },
      { stage: "loop", in: 14000, out: 300, cached: 12900, tools: 38, chars },
    ]);
  });
});
