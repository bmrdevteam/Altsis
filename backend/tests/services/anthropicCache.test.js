import { withAnthropicCache } from "../../src/services/anthropicCache.js";
import { anthropicBuildBody } from "../../src/services/aiProvider.js";
import { anthropicUsage } from "../../src/services/aiProviderUsage.js";
import { normalizeUsage } from "../../src/alter/providers/usage.js";

describe("Anthropic 프롬프트 캐시 지정", () => {
  test("요청에 자동 캐시와 마지막 도구 지정을 단다", () => {
    const body = anthropicBuildBody({
      model: "claude-haiku-5-5",
      systemInstruction: "지시",
      messages: [{ role: "user", content: "안녕" }],
      tools: [
        { name: "a", description: "", parameters: { type: "object", properties: {} } },
        { name: "b", description: "", parameters: { type: "object", properties: {} } },
      ],
    });
    expect(body.cache_control).toEqual({ type: "ephemeral" });
    expect(body.tools[0]).not.toHaveProperty("cache_control");
    expect(body.tools[1].cache_control).toEqual({ type: "ephemeral" });
  });

  test("도구 없는 요청은 자동 캐시만", () => {
    const body = withAnthropicCache({ model: "m", messages: [] });
    expect(body.cache_control).toEqual({ type: "ephemeral" });
    expect(body).not.toHaveProperty("tools");
  });

  test("캐시 읽기·쓰기 토큰도 입력 전체로 센다(Alt가 캐시로 줄지 않음)", () => {
    const raw = { input_tokens: 100, cache_read_input_tokens: 9000, cache_creation_input_tokens: 400, output_tokens: 50 };
    expect(anthropicUsage(raw)).toEqual({ promptTokens: 9500, candidatesTokens: 50, thoughtsTokens: 0, totalTokens: 9550, cachedTokens: 9000, cacheWriteTokens: 400 });
    expect(normalizeUsage(raw)).toMatchObject({ promptTokens: 9500, totalTokens: 9550, cachedTokens: 9000 });
    // 이미 정규화된 값은 다시 더하지 않는다.
    expect(normalizeUsage(anthropicUsage(raw))).toMatchObject({ promptTokens: 9500, totalTokens: 9550 });
  });
});
