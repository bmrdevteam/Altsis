import {
  AiRunOverrideError,
  aiRunOverride,
  credentialsForRunModel,
  keepRunEffort,
  parseAiRunOverride,
  runEffortOr,
  runGeminiTools,
  withAiRunOverride,
} from "../../src/services/aiRunOverride.js";
import { openaiBuildBody } from "../../src/services/aiProvider.js";

const TOOL = { name: "get_my_courses", description: "d", parameters: { type: "object", properties: {} } };

describe("측정 회차 모델·추론 강도 덮어쓰기", () => {
  test("요청 값을 검사한다", () => {
    expect(parseAiRunOverride({})).toBeNull();
    expect(parseAiRunOverride({ model: "gpt-6-luna", effort: "HIGH" })).toEqual({ model: "gpt-6-luna", effort: "high" });
    expect(() => parseAiRunOverride({ effort: "ultra" })).toThrow(AiRunOverrideError);
    expect(() => parseAiRunOverride({ model: "gpt 6; rm" })).toThrow(AiRunOverrideError);
  });

  test("Gemini 도구 방식(tools)도 회차마다 정한다(#2179)", async () => {
    expect(parseAiRunOverride({ tools: "Native" })).toEqual({ tools: "native" });
    expect(parseAiRunOverride({ tier: "upper" })).toEqual({ tier: "upper" });
    expect(() => parseAiRunOverride({ tier: "max" })).toThrow(AiRunOverrideError);
    expect(parseAiRunOverride({ tier: "upper", upper: "gpt-6-x" })).toEqual({ tier: "upper", upper: "gpt-6-x" });
    expect(() => parseAiRunOverride({ upper: "gpt 6; rm" })).toThrow(AiRunOverrideError);
    expect(() => parseAiRunOverride({ tools: "both" })).toThrow(AiRunOverrideError);
    expect(runGeminiTools()).toBe("");
    const seen = await withAiRunOverride({ tools: "native" }, async () => {
      await new Promise((r) => setTimeout(r, 1));
      return runGeminiTools();
    });
    expect(seen).toBe("native");
    expect(runGeminiTools()).toBe("");
  });

  test("덮어쓰기 안의 비동기 호출까지 같은 값을 본다", async () => {
    expect(aiRunOverride()).toBeNull();
    const seen = await withAiRunOverride({ effort: "medium" }, async () => {
      await new Promise((r) => setTimeout(r, 1));
      return runEffortOr("low");
    });
    expect(seen).toBe("medium");
    expect(runEffortOr("low")).toBe("low");
  });

  test("OpenAI 본문의 reasoning_effort는 측정 강도를 따른다(도구가 있어도)", async () => {
    const base = { model: "gpt-6-luna", messages: [{ role: "user", content: "hi" }], maxTokens: 1000, tools: [TOOL] };
    expect(openaiBuildBody(base).reasoning_effort).toBe("low");
    const body = await withAiRunOverride({ effort: "high" }, async () => openaiBuildBody(base));
    expect(body.reasoning_effort).toBe("high");
  });

  test("측정 강도를 바꾸는 재시도는 막는다", async () => {
    const current = { reasoning_effort: "high" };
    const lowered = { reasoning_effort: "none" };
    expect(keepRunEffort(current, lowered)).toBe(lowered);
    expect(await withAiRunOverride({ effort: "high" }, async () => keepRunEffort(current, lowered))).toBeNull();
    const sameEffort = { reasoning_effort: "high", max_tokens: 10 };
    expect(await withAiRunOverride({ effort: "high" }, async () => keepRunEffort(current, sameEffort))).toBe(sameEffort);
  });

  test("모델 키는 학원 자체 키, 다음 소유자 기본 키에서 같은 제공자만", () => {
    const academy = { aiProvider: "gemini", aiApiKey: "g" };
    const platform = { aiProvider: "openai", aiApiKey: "o" };
    expect(credentialsForRunModel(academy, platform, "gpt-6-luna")).toEqual({ source: "platform", apiKey: "o", provider: "openai", model: "gpt-6-luna" });
    expect(credentialsForRunModel({ aiProvider: "openai", aiApiKey: "a" }, platform, "gpt-6-luna").source).toBe("academy");
    expect(credentialsForRunModel(academy, { aiProvider: "gemini", aiApiKey: "x" }, "gpt-6-luna")).toBeNull();
    expect(credentialsForRunModel(academy, platform, "unknown-model")).toBeNull();
  });
});

describe("측정 턴의 제공자 오류", () => {
  test("덮어쓴 턴에서만 까닭을 모으고 키 조각은 가린다", async () => {
    const { noteRunError } = await import("../../src/services/aiRunOverride.js");
    const err = Object.assign(new Error("x"), { status: 400, apiMessage: "Incorrect API key provided: sk-abc***xyz" });
    expect(noteRunError(err)).toBe(err);
    const seen = await withAiRunOverride({ effort: "low" }, async () => {
      noteRunError(err);
      return aiRunOverride().providerErrors;
    });
    expect(seen).toEqual(["400 Incorrect API key provided: sk-…"]);
  });
});
