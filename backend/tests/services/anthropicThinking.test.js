/** 생각하는 Claude 모델의 생각을 도구 걸음 사이에 잇는다(services/anthropicThinking.js). */
import { generateText } from "../../src/services/aiProvider.js";
import { withAiRunOverride } from "../../src/services/aiRunOverride.js";

const MODEL = "claude-haiku-5-5";
const thinking = { type: "thinking", thinking: "", signature: "sig" };
const reply = (body, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
const toolStep = { content: [thinking, { type: "tool_use", id: "t1", name: "run_code", input: { code: "1" } }], usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: "tool_use" };
const done = { content: [{ type: "text", text: "끝" }], usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: "end_turn" };
const tools = [{ name: "run_code", description: "", parameters: { type: "object", properties: {} } }];
const call = (messages, extra = {}) => generateText({ provider: "anthropic", apiKey: "k", model: MODEL, messages, tools, maxTokens: 8192, ...extra });
const nextMessages = (toolCalls) => [
  { role: "user", content: "셈해 줘" },
  { role: "assistant", content: "", toolCalls },
  { role: "tool", toolCallId: "t1", content: "3" },
];

describe("anthropicThinking", () => {
  const realFetch = global.fetch;
  let sent;
  const answer = (...replies) => {
    sent = [];
    global.fetch = async (_url, init) => {
      sent.push({ headers: init.headers, body: JSON.parse(init.body) });
      return replies.shift();
    };
  };
  afterEach(() => {
    global.fetch = realFetch;
  });

  test("생각 블록을 도구 호출에 실어 다음 걸음에 그대로 돌려준다", async () => {
    answer(reply(toolStep), reply(done));
    const first = await call([{ role: "user", content: "셈해 줘" }]);
    await call(nextMessages(first.toolCalls));
    expect(sent[0].body.thinking).toBeUndefined();
    expect(sent[0].headers["anthropic-beta"]).toBeUndefined();
    expect(sent[1].body.messages[1].content[0]).toEqual(thinking);
    expect(sent[1].body.thinking.block_binding.prefix_mismatch_behavior).toBe("drop_block");
    expect(sent[1].headers["anthropic-beta"]).toMatch(/thinking-binding/);
  });
  test("다른 모델의 생각은 돌려주지 않고, 거절되면 생각을 빼고 다시 보낸다", async () => {
    answer(reply(toolStep), reply(done), reply({ error: { message: "Invalid `signature` in `thinking` block" } }, 400), reply(done));
    const first = await call([{ role: "user", content: "셈해 줘" }]);
    await call(nextMessages(first.toolCalls), { model: "claude-sonnet-5-6" });
    expect(sent[1].body.messages[1].content.map((b) => b.type)).toEqual(["tool_use"]);
    expect((await call(nextMessages(first.toolCalls))).text).toBe("끝");
    expect(sent[3].body.messages[1].content.map((b) => b.type)).toEqual(["tool_use"]);
    expect(sent[3].body.thinking).toBeUndefined();
  });
  test("측정이 정한 강도를 보내고, 끊긴 답을 알린다", async () => {
    answer(reply({ ...done, stop_reason: "max_tokens" }));
    const out = await withAiRunOverride({ effort: "high" }, () => call([{ role: "user", content: "셈해 줘" }]));
    expect(sent[0].body.output_config).toEqual({ effort: "high" });
    expect(out.finish).toBe("length");
  });
});
