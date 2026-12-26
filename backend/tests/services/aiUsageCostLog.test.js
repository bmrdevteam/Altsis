/** CTRL 월 사용량(Alt)은 원가가 아니라 토큰 수에 모델 배수를 곱해 센다. */
import { logAIUsage } from "../../src/services/aiUsage.js";
import { runAlterImage } from "../../src/services/alterImage.js";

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
  expect(mockCreate.mock.calls[0][0]).toMatchObject({ model: "gpt-image-2", costBasis: "call", totalTokens: 1100 });
  expect(mockCreate.mock.calls[0][0].costUsd).toBeCloseTo((100 * 5 + 1000 * 30) / 1_000_000, 10);
});
