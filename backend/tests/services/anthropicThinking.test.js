/** 생각하는 Claude 모델의 생각을 도구 걸음 사이에 잇는다(services/anthropicThinking.js). */
import { generateText } from "../../src/services/aiProvider.js";
import { llm } from "../../src/services/alterLlm.js";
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
  test("깊이 생각하게 한 호출만 effort를 올리고, 측정이 정한 강도가 먼저다", async () => {
    answer(reply(done), reply(done), reply(done), reply(done));
    const messages = [{ role: "user", content: "안내문 써 줘" }];
    const req = { provider: "anthropic", apiKey: "k", model: MODEL, messages, maxTokens: 8192 };
    await llm.plain({ ...req, deep: true });
    await llm.plain(req);
    await withAiRunOverride({ effort: "low" }, () => llm.plain({ ...req, deep: true }));
    await llm.plain({ ...req, model: "claude-haiku-4-5", deep: true });
    expect(sent.map((one) => one.body.output_config?.effort)).toEqual(["high", undefined, "low", undefined]);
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
  test("긴 글에는 생각할 몫을 따로 더하고, 생각하지 않는 모델의 한도는 그대로 둔다", async () => {
    answer(reply(done), reply(done), reply(done), reply(done));
    await call([{ role: "user", content: "수업안 써 줘" }]);
    await call([{ role: "user", content: "판단해 줘" }], { maxTokens: 300 });
    await call([{ role: "user", content: "연결 확인" }], { maxTokens: 32 });
    await call([{ role: "user", content: "수업안 써 줘" }], { model: "claude-haiku-4-5" });
    expect(sent.map((one) => one.body.max_tokens)).toEqual([16384, 4096, 256, 8192]);
  });
  test("한도에서 끊긴 마지막 도구 호출은 반쪽이라 빼고, 앞의 온전한 호출은 남긴다", async () => {
    const whole = { type: "tool_use", id: "t1", name: "run_code", input: { code: "1" } };
    const half = { type: "tool_use", id: "t2", name: "run_code", input: {} };
    answer(reply({ ...toolStep, content: [thinking, half], stop_reason: "max_tokens" }), reply({ ...toolStep, content: [thinking, whole, half], stop_reason: "max_tokens" }), reply(toolStep));
    const alone = await call([{ role: "user", content: "셈해 줘" }]);
    expect(alone).toMatchObject({ toolCalls: [], finish: "length" });
    expect((await call([{ role: "user", content: "셈해 줘" }])).toolCalls.map((one) => one.id)).toEqual(["t1"]);
    expect((await call([{ role: "user", content: "셈해 줘" }])).toolCalls).toHaveLength(1);
  });
});

test("모델이 답하지 않은 까닭을 거절과 한도로 가려 돌려준다", async () => {
  const realFetch = global.fetch;
  const ask = async (body) => {
    global.fetch = async () => reply({ content: [], usage: { input_tokens: 1, output_tokens: 1 }, ...body });
    return generateText({ provider: "anthropic", apiKey: "k", model: MODEL, messages: [{ role: "user", content: "퀴즈" }], maxTokens: 8000 });
  };
  try {
    expect(await ask({ stop_reason: "refusal", stop_details: { category: "reasoning_extraction" } })).toMatchObject({ text: "", finish: "refusal", refusal: "reasoning_extraction" });
    expect((await ask({ stop_reason: "max_tokens" })).finish).toBe("length");
  } finally {
    global.fetch = realFetch;
  }
});
