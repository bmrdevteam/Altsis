/** CTRL 월 사용량(Alt)은 토큰 × 모델 배수에 웹 검색 횟수를 더해 세고, 그림은 한 장 값으로 센다. */
import { logAIUsage, usageAlts } from "../../src/services/aiUsage.js";
import { runAlterImage } from "../../src/services/alterImage.js";
import { countTurnAlts, turnAltTokens } from "../../src/services/turnAlts.js";

const mockCreate = jest.fn();
const mockIncrement = jest.fn();
const mockKeySource = jest.fn();
jest.mock("../../src/models/index.js", () => ({ AIUsageLog: () => ({ create: (row) => mockCreate(row) }) }));
jest.mock("../../src/services/aiCredentials.js", () => ({ getAcademyAiKeySource: () => mockKeySource() }));
jest.mock("../../src/services/academyStorage.js", () => ({ incrementTokenUsage: (...args) => mockIncrement(...args) }));

const user = { _id: "u1", userId: "teacher1", userName: "교사" };
const tokenUsage = { promptTokens: 15000, candidatesTokens: 6000, thoughtsTokens: 0, totalTokens: 21000 };

beforeEach(() => {
  mockCreate.mockReset().mockResolvedValue({});
  mockIncrement.mockReset();
  mockKeySource.mockReset().mockResolvedValue("platform");
});

test.each([
  ["claude-haiku-5-5", 21000],
  ["claude-sonnet-5-6", 840000],
  ["claude-opus-5-5", 21000], // 배수를 정하지 않은 모델은 1배
])("%s: CTRL 사용량은 배수를 곱한 토큰이다", async (model, altTokens) => {
  await logAIUsage("a1", { user, provider: "anthropic", model, feature: "chat", success: true, tokenUsage });
  expect(mockCreate.mock.calls[0][0]).toMatchObject({ totalTokens: 21000, altTokens, costBasis: "tokens", keySource: "platform" });
  expect(mockCreate.mock.calls[0][0].costUsd).toBeGreaterThan(0);
  expect(mockIncrement).toHaveBeenCalledWith("a1", altTokens);
});

test("학원 자체 키도 원가는 남기고 CTRL 사용량에는 넣지 않는다", async () => {
  mockKeySource.mockResolvedValue("academy");
  await logAIUsage("a1", { user, provider: "anthropic", model: "claude-haiku-5-5", feature: "chat", success: true, tokenUsage });
  expect(mockCreate.mock.calls[0][0].costUsd).toBeCloseTo(0.0045, 10);
  expect(mockIncrement).not.toHaveBeenCalled();
});

test.each([
  ["anthropic", "claude-haiku-5-5", 15],
  ["openai", "gpt-6-luna", 15],
  ["gemini", "gemini-3.5-flash-lite", 20],
  ["gemini", "gemini-2.5-flash", 50],
])("%s %s: 웹 검색은 한 번에 정한 Alt를 더하고 그 몫을 따로 남긴다", async (provider, model, alts) => {
  const usage = { ...tokenUsage, searchCount: 2 };
  await logAIUsage("a1", { user, provider, model, feature: "chat", success: true, tokenUsage: usage });
  const row = mockCreate.mock.calls[0][0];
  expect(row.feeTokens).toBe(2 * alts * 10_000);
  expect(row.altTokens - row.feeTokens).toBe(usageAlts({ provider, model, feature: "chat", success: true, tokenUsage }).altTokens);
  expect(mockIncrement).toHaveBeenCalledWith("a1", row.altTokens);
});

test("그림은 학원 글 모델이 아니라 실제로 그린 모델 이름과 값으로 남긴다", async () => {
  const body = {
    data: [{ b64_json: Buffer.from("png").toString("base64") }],
    usage: { input_tokens: 100, output_tokens: 1000, total_tokens: 1100 },
  };
  const result = await runAlterImage({
    ctx: {
      user,
      academyId: "a1",
      academy: { aiProvider: "openai", aiModel: "gpt-6-luna", aiApiKey: "sk-real" },
      fetchImage: async () => new Response(JSON.stringify(body), { status: 200 }),
    },
    prompt: "나무",
    countToday: async () => 0,
    storeImage: async () => ({ ok: true, key: "k", url: "https://x/y.png" }),
  });
  expect(result.ok).toBe(true);
  expect(mockCreate.mock.calls[0][0]).toMatchObject({ model: "gpt-image-2", costBasis: "call", totalTokens: 1100, altTokens: 800_000, feeTokens: 800_000 });
  expect(mockCreate.mock.calls[0][0].costUsd).toBeCloseTo((100 * 5 + 1000 * 30) / 1_000_000, 10);
});

test("그림 AI를 따로 정한 학원은 글 AI가 아니라 그 제공자와 키로 그리고, 그쪽 이름으로 남긴다", async () => {
  const seen = [];
  const run = (aiImage) =>
    runAlterImage({
      ctx: {
        user,
        academyId: "a1",
        academy: { aiProvider: "anthropic", aiModel: "claude-haiku-5-5", aiApiKey: "sk-text", aiImage },
        fetchImage: async (url, init) => {
          seen.push([String(url), init.headers["x-goog-api-key"]]);
          return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: "cG5n" } }] } }], usageMetadata: { promptTokenCount: 0, candidatesTokenCount: 1120, totalTokenCount: 1120 } }), { status: 200 });
        },
      },
      prompt: "나무",
      countToday: async () => 0,
      storeImage: async () => ({ ok: true, key: "k", url: "https://x/y.png" }),
    });
  expect((await run({ provider: "gemini", apiKey: "g-image" })).ok).toBe(true);
  expect(seen).toEqual([[expect.stringContaining("gemini-3.1-flash-lite-image:generateContent"), "g-image"]]);
  expect(mockCreate.mock.calls[0][0]).toMatchObject({ provider: "gemini", model: "gemini-3.1-flash-lite-image", altTokens: 500_000, costUsd: 0.0336 });
  expect(await run({ provider: "", apiKey: "" })).toEqual({ ok: false, error: "UNSUPPORTED" });
  expect(seen).toHaveLength(1);
});

test("답에 적는 Alt는 한도에 남는 Alt와 같고, 기록을 기다리지 않아도 바로 센다", async () => {
  const usage = { ...tokenUsage, searchCount: 1 };
  const logs = [];
  const counted = await countTurnAlts(async () => {
    logs.push(logAIUsage("a1", { user, provider: "openai", model: "gpt-6-luna", feature: "chat", success: true, tokenUsage: usage }));
    logs.push(logAIUsage("a1", { user, provider: "anthropic", model: "claude-haiku-5-5", feature: "chat", success: false, tokenUsage }));
    return turnAltTokens();
  });
  await Promise.all(logs);
  expect(counted).toBe(mockCreate.mock.calls.reduce((sum, [row]) => sum + row.altTokens, 0));
  expect(counted).toBe(21000 * 1.3 + 150000 + 21000);
  expect(turnAltTokens()).toBeUndefined();
});
