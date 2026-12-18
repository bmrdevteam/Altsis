import { withAiRunOverride } from "../../src/services/aiRunOverride.js";
import {
  OPENAI_RESPONSES_URL,
  openaiResponsesBody,
  openaiResponsesGenerate,
  openaiResponsesWanted,
  responsesResult,
} from "../../src/services/openaiResponses.js";
import { generateText } from "../../src/services/aiProvider.js";

const TOOL = { name: "get_my_courses", description: "d", parameters: { type: "object", properties: {} } };

describe("Responses API 길(측정이 강도를 덮어쓴 도구 호출)", () => {
  test("덮어쓴 강도가 none 밖이고 도구가 있을 때만 탄다", async () => {
    expect(openaiResponsesWanted([TOOL])).toBe(false);
    await withAiRunOverride({ effort: "high" }, async () => {
      expect(openaiResponsesWanted([TOOL])).toBe(true);
      expect(openaiResponsesWanted([])).toBe(false);
    });
    await withAiRunOverride({ effort: "none" }, async () => {
      expect(openaiResponsesWanted([TOOL])).toBe(false);
    });
    await withAiRunOverride({ model: "gpt-6-luna" }, async () => {
      expect(openaiResponsesWanted([TOOL])).toBe(false);
    });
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
