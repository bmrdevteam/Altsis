import {
  anthropicAcceptsSampling,
  anthropicBodyWithoutSampling,
  anthropicBuildBody,
  generateText,
  resetAnthropicSamplingCache,
} from "../../src/services/aiProvider.js";
import { keyTestFailure } from "../../src/controllers/ai.js";

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => JSON.stringify(body),
});

const okMessage = {
  content: [{ type: "text", text: "hello" }],
  usage: { input_tokens: 3, output_tokens: 1 },
  stop_reason: "end_turn",
};

describe("Anthropic sampling parameters", () => {
  const realFetch = global.fetch;

  afterEach(() => {
    global.fetch = realFetch;
    resetAnthropicSamplingCache();
  });

  test.each([
    ["claude-3-5-sonnet-latest", true],
    ["claude-3-haiku-20240307", true],
    ["claude-sonnet-4-20250514", true],
    ["claude-opus-4-1", true],
    ["claude-haiku-4-5", true],
    ["claude-haiku-4-5-20251001", true],
    ["claude-sonnet-4-6", true],
    ["claude-opus-4-7", false],
    ["claude-opus-4-8", false],
    ["claude-sonnet-5", false],
    ["claude-sonnet-5-5", false],
    ["claude-haiku-5-5", false],
    ["claude-opus-5-5", false],
    ["claude-fable-5-2", false],
    ["claude-something-new", false],
    ["", false],
  ])("%s accepts temperature: %s", (model, expected) => {
    expect(anthropicAcceptsSampling(model)).toBe(expected);
  });

  test("new models get no temperature in the body", () => {
    const body = anthropicBuildBody({
      model: "claude-haiku-5-5",
      messages: [{ role: "user", content: "hi" }],
      temperature: 0,
      maxTokens: 32,
    });
    expect(body).not.toHaveProperty("temperature");
    expect(body.max_tokens).toBe(256); // 생각하는 모델은 한도 하한을 둔다(anthropicThinking.js)
  });

  test("older models keep temperature", () => {
    const body = anthropicBuildBody({
      model: "claude-haiku-4-5",
      messages: [{ role: "user", content: "hi" }],
      temperature: 0,
    });
    expect(body.temperature).toBe(0);
  });

  test("only sampling 400s are rewritten", () => {
    const body = { model: "m", temperature: 0, max_tokens: 10 };
    expect(
      anthropicBodyWithoutSampling(body, {
        status: 400,
        apiMessage: "`temperature` is deprecated for this model.",
      })
    ).toEqual({ model: "m", max_tokens: 10 });
    expect(
      anthropicBodyWithoutSampling(body, { status: 400, apiMessage: "max_tokens too large" })
    ).toBeNull();
    expect(
      anthropicBodyWithoutSampling(body, { status: 401, apiMessage: "temperature" })
    ).toBeNull();
  });

  test("a 400 on temperature retries once without it and is remembered", async () => {
    const bodies = [];
    global.fetch = jest.fn(async (_url, options) => {
      const body = JSON.parse(options.body);
      bodies.push(body);
      if ("temperature" in body) {
        return jsonResponse(
          {
            type: "error",
            error: {
              type: "invalid_request_error",
              message: "`temperature` is deprecated for this model.",
            },
          },
          400
        );
      }
      return jsonResponse(okMessage);
    });

    const result = await generateText({
      provider: "anthropic",
      apiKey: "sk-ant-test",
      model: "claude-sonnet-4-6",
      messages: [{ role: "user", content: "hi" }],
      temperature: 0,
      maxTokens: 32,
    });
    expect(result.text).toBe("hello");
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).not.toHaveProperty("temperature");
    expect(anthropicAcceptsSampling("claude-sonnet-4-6")).toBe(false);
  });
});

describe("key test failure messages", () => {
  test("only 401/403 say the key is invalid", () => {
    expect(keyTestFailure({ status: 401, apiMessage: "invalid x-api-key" })).toMatchObject({
      valid: false,
      errorKind: "auth",
    });
    expect(keyTestFailure({ status: 403 }).errorKind).toBe("auth");
  });

  test("model and request errors keep the key valid and show the provider message", () => {
    const model = keyTestFailure({ status: 404, apiMessage: "model: x was not found" });
    expect(model).toMatchObject({ valid: true, errorKind: "model" });
    expect(model.error).toContain("model: x was not found");
    expect(model.error).not.toContain("API 키가 유효하지");

    const request = keyTestFailure({ status: 400, apiMessage: "`temperature` is deprecated" });
    expect(request).toMatchObject({ valid: true, errorKind: "request" });
  });
});
