import { withAiRunOverride } from "../../src/services/aiRunOverride.js";
import {
  OPENAI_RESPONSES_URL,
  openaiResponsesBody,
  openaiResponsesEffort,
  openaiResponsesGenerate,
  resetOpenaiResponsesRefusals,
  responsesResult,
} from "../../src/services/openaiResponses.js";
import { generateText } from "../../src/services/aiProvider.js";

const TOOL = { name: "get_my_courses", description: "d", parameters: { type: "object", properties: {} } };

describe("Responses API 길(추론 모델의 도구 호출)", () => {
  afterEach(() => {
    delete process.env.ALTER_OPENAI_TOOL_EFFORT;
    resetOpenaiResponsesRefusals();
  });

  test("도구가 있는 추론 모델은 low, 환경값과 측정 강도가 차례로 앞선다", async () => {
    expect(openaiResponsesEffort("gpt-6-luna", [TOOL])).toBe("low");
    expect(openaiResponsesEffort("gpt-5.6-luna", [TOOL])).toBe("low");
    expect(openaiResponsesEffort("gpt-6-luna", [])).toBe("");
    expect(openaiResponsesEffort("gpt-5-mini", [TOOL])).toBe(""); // Chat Completions가 도구와 low를 함께 받는다
    expect(openaiResponsesEffort("gpt-4o", [TOOL])).toBe("");
    process.env.ALTER_OPENAI_TOOL_EFFORT = "none";
    expect(openaiResponsesEffort("gpt-6-luna", [TOOL])).toBe("");
    await withAiRunOverride({ effort: "high" }, async () => expect(openaiResponsesEffort("gpt-6-luna", [TOOL])).toBe("high"));
    delete process.env.ALTER_OPENAI_TOOL_EFFORT;
    await withAiRunOverride({ effort: "none" }, async () => expect(openaiResponsesEffort("gpt-6-luna", [TOOL])).toBe(""));
  });

  test("한 걸음의 추론을 같은 모델의 다음 걸음에만 돌려준다", () => {
    const thought = { type: "reasoning", id: "rs_1", summary: [], encrypted_content: "LOCKED" };
    const { toolCalls } = responsesResult({ output: [thought, { type: "function_call", call_id: "c1", name: "get_my_courses", arguments: "{}" }] }, "gpt-6-luna");
    const messages = [{ role: "assistant", content: "", toolCalls }, { role: "tool", toolCallId: "c1", content: "[]" }];
    const inputOf = (model) => openaiResponsesBody({ model, effort: "low", tools: [TOOL], messages }).input;
    expect(inputOf("gpt-6-luna")[0]).toEqual(thought);
    expect(inputOf("gpt-6-luna")[1].type).toBe("function_call");
    expect(inputOf("gpt-5.6-luna").map((item) => item.type)).toEqual(["function_call", "function_call_output"]);
  });

  test("출력 한도에서 끊긴 응답을 알린다", () => {
    expect(responsesResult({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [] }).finish).toBe("length");
  });

  test("거절하면 한 번만 겪고 Chat Completions로 간다. 서버 오류와 측정 강도의 거절은 드러낸다", async () => {
    let calls = 0;
    const fail = (status) => async () => {
      calls += 1;
      throw Object.assign(new Error("x"), { status });
    };
    const args = { apiKey: "k", model: "gpt-6-luna", messages: [], tools: [TOOL] };
    await expect(openaiResponsesGenerate(args, fail(503), (n) => n)).rejects.toThrow();
    await expect(withAiRunOverride({ effort: "low" }, () => openaiResponsesGenerate(args, fail(400), (n) => n))).rejects.toThrow();
    expect(await openaiResponsesGenerate(args, fail(400), (n) => n)).toBeNull();
    calls = 0;
    expect(await openaiResponsesGenerate(args, fail(400), (n) => n)).toBeNull();
    expect(calls).toBe(0);
  });

  test("대화와 도구 결과를 Responses 입력 항목으로 옮긴다", () => {
    const body = openaiResponsesBody({
      model: "gpt-6-luna",
      systemInstruction: "sys",
      effort: "medium",
      maxOutputTokens: 4096,
      tools: [TOOL],
      messages: [
        { role: "user", content: [{ type: "text", text: "내 수업" }, { type: "image", mimeType: "image/png", data: "AAA" }] },
        { role: "assistant", content: "찾아볼게요", toolCalls: [{ id: "c1", name: "get_my_courses", arguments: { a: 1 } }] },
        { role: "tool", toolCallId: "c1", content: "[]" },
        { role: "user", content: "고마워" },
      ],
    });
    expect(body).toMatchObject({
      model: "gpt-6-luna",
      instructions: "sys",
      reasoning: { effort: "medium" },
      max_output_tokens: 4096,
      store: false,
      tool_choice: "auto",
      tools: [{ type: "function", name: "get_my_courses", description: "d", strict: false }],
    });
    expect(body.input).toEqual([
      {
        role: "user",
        content: [
          { type: "input_text", text: "내 수업" },
          { type: "input_image", image_url: "data:image/png;base64,AAA" },
        ],
      },
      { role: "assistant", content: "찾아볼게요" },
      { type: "function_call", call_id: "c1", name: "get_my_courses", arguments: '{"a":1}' },
      { type: "function_call_output", call_id: "c1", output: "[]" },
      { role: "user", content: "고마워" },
    ]);
  });

  test("응답에서 글·도구 호출·토큰 수를 꺼낸다", () => {
    const out = responsesResult({
      output: [
        { type: "reasoning", summary: [] },
        { type: "message", content: [{ type: "output_text", text: "네" }] },
        { type: "function_call", call_id: "c9", name: "get_my_courses", arguments: '{"x":2}' },
      ],
      usage: {
        input_tokens: 100,
        output_tokens: 30,
        total_tokens: 130,
        input_tokens_details: { cached_tokens: 40 },
        output_tokens_details: { reasoning_tokens: 20 },
      },
    });
    expect(out).toEqual({
      text: "네",
      toolCalls: [{ id: "c9", name: "get_my_courses", arguments: { x: 2 } }],
      tokenUsage: { promptTokens: 100, candidatesTokens: 30, thoughtsTokens: 20, totalTokens: 130, cachedTokens: 40 },
    });
  });

  test("generate가 덮어쓴 강도를 Responses로 보낸다", async () => {
    const sent = [];
    const postJson = async (url, apiKey, body) => {
      sent.push({ url, apiKey, body });
      return { output: [{ type: "message", content: [{ type: "output_text", text: "ok" }] }], usage: null };
    };
    const out = await withAiRunOverride({ effort: "high" }, () =>
      openaiResponsesGenerate({ apiKey: "k", model: "gpt-6-luna", messages: [], tools: [TOOL], maxTokens: 800 }, postJson, (n) => Math.max(n, 4096))
    );
    expect(out.text).toBe("ok");
    expect(sent[0]).toMatchObject({ url: OPENAI_RESPONSES_URL, apiKey: "k", body: { reasoning: { effort: "high" }, max_output_tokens: 4096 } });
  });

  test("aiProvider openai generate가 측정 강도일 때 /v1/responses로 보낸다", async () => {
    const realFetch = global.fetch;
    const urls = [];
    global.fetch = async (url, opts) => {
      urls.push({ url, body: JSON.parse(opts.body) });
      return { ok: true, json: async () => ({ output: [{ type: "message", content: [{ type: "output_text", text: "hi" }] }] }) };
    };
    try {
      const out = await withAiRunOverride({ effort: "low" }, () =>
        generateText({ provider: "openai", apiKey: "k", model: "gpt-6-luna", messages: [{ role: "user", content: "a" }], tools: [TOOL], maxTokens: 500 })
      );
      expect(out.text).toBe("hi");
      expect(urls[0].url).toBe(OPENAI_RESPONSES_URL);
      expect(urls[0].body.reasoning).toEqual({ effort: "low" });
    } finally {
      global.fetch = realFetch;
    }
  });
});
