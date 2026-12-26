/** 그림 AI: 어느 키로 그릴지, 무엇을 저장할지, 화면에 무엇을 보낼지. 키는 가려서만 내보낸다. */
jest.mock("../../src/models/Academy.js", () => ({ Academy: { findOne: jest.fn() } }));
jest.mock("../../src/services/platformSettings.js", () => ({
  ...jest.requireActual("../../src/services/platformSettings.js"),
  getPlatformSettings: jest.fn(),
}));

import { Academy } from "../../src/models/Academy.js";
import { loadAcademyForAi } from "../../src/services/aiCredentials.js";
import { imageCredentials, imageSettingView, planImageSetting } from "../../src/services/aiImageSetting.js";
import { getPlatformSettings } from "../../src/services/platformSettings.js";

const CLAUDE = { aiProvider: "anthropic", aiApiKey: "sk-ant-text-key" };
const GEMINI = { aiProvider: "gemini", aiApiKey: "g-text-key-1234" };
const listModels = jest.fn();
beforeEach(() => listModels.mockReset().mockResolvedValue([]));

test("고르지 않았으면 글 AI를 따르고, 그림을 못 만드는 제공자면 쓸 수 없다", () => {
  expect(imageCredentials(GEMINI)).toEqual({ provider: "gemini", apiKey: GEMINI.aiApiKey });
  expect(imageCredentials(CLAUDE)).toEqual({ provider: "", apiKey: "" });
  expect(imageCredentials(null)).toEqual({ provider: "", apiKey: "" });
});

test("고른 제공자의 키를 쓰고, 「사용 안 함」이면 글 키가 있어도 쓰지 않는다", () => {
  expect(imageCredentials({ ...CLAUDE, aiImageProvider: "openai", aiImageApiKey: "sk-image" })).toEqual({ provider: "openai", apiKey: "sk-image" });
  expect(imageCredentials({ ...GEMINI, aiImageProvider: "none" })).toEqual({ provider: "", apiKey: "" });
  // 글 AI의 회사가 바뀌면 그 키를 그림에 쓰지 않는다.
  expect(imageCredentials({ ...CLAUDE, aiImageProvider: "gemini" })).toEqual({ provider: "gemini", apiKey: "" });
});

test("화면에는 가린 키만 보낸다", () => {
  const view = imageSettingView({ ...CLAUDE, aiImageProvider: "gemini", aiImageApiKey: "g-image-key-123456" });
  expect(view).toMatchObject({ selected: "gemini", ready: true, sharedProvider: null });
  expect(view.apiKeyHint).toBeTruthy();
  expect(JSON.stringify(view)).not.toMatch(/g-image-key-123456|sk-ant-text-key/);
  expect(imageSettingView({ ...GEMINI, aiModel: "gemini-3.5-flash-lite" })).toMatchObject({ selected: "gemini", ready: true, apiKeyHint: null, sharedProvider: "gemini", textName: expect.stringMatching(/Gemini/) });
  expect(imageSettingView(CLAUDE)).toMatchObject({ selected: "none", ready: false });
});

test("저장: 새 키는 확인한 뒤 저장하고, 막힌 키는 저장하지 않는다", async () => {
  expect(await planImageSetting(CLAUDE, { provider: "gemini", apiKey: " g-new " }, { listModels })).toEqual({
    set: { aiImageProvider: "gemini", aiImageApiKey: "g-new" },
    dropKey: false,
  });
  expect(listModels).toHaveBeenCalledWith({ provider: "gemini", apiKey: "g-new" });
  listModels.mockRejectedValue(Object.assign(new Error("no"), { status: 401 }));
  expect(await planImageSetting(CLAUDE, { provider: "gemini", apiKey: "bad" }, { listModels })).toEqual({ error: "AI_INVALID_API_KEY" });
  listModels.mockRejectedValue(Object.assign(new Error("down"), { status: 503 }));
  await expect(planImageSetting(CLAUDE, { provider: "gemini", apiKey: "x" }, { listModels })).rejects.toThrow("down");
});

test("저장: 키 없이 되는 것은 같은 회사의 글 키나 이미 저장한 키뿐이다", async () => {
  const plan = (ai, body) => planImageSetting(ai, body, { listModels });
  expect(await plan(CLAUDE, { provider: "openai" })).toEqual({ error: "APIKEY_REQUIRED" });
  expect(await plan(GEMINI, { provider: "gemini" })).toEqual({ set: { aiImageProvider: "gemini" }, dropKey: true });
  const saved = { ...CLAUDE, aiImageProvider: "openai", aiImageApiKey: "sk-image" };
  expect(await plan(saved, { provider: "openai", apiKey: "" })).toEqual({ set: { aiImageProvider: "openai" }, dropKey: false });
  expect(await plan(saved, { provider: "gemini" })).toEqual({ error: "APIKEY_REQUIRED" });
  expect(await plan(saved, { provider: "none" })).toEqual({ set: { aiImageProvider: "none" }, dropKey: true });
  expect(await plan(saved, { provider: "anthropic", apiKey: "k" })).toEqual({ error: "PROVIDER_INVALID" });
  expect(await plan(saved, undefined)).toEqual({ error: "PROVIDER_INVALID" });
  expect(listModels).not.toHaveBeenCalled();
});

test("소유자 기본 키를 쓰는 학원은 소유자의 그림 키를, 자체 키 학원은 자기 것만 쓴다", async () => {
  getPlatformSettings.mockResolvedValue({ ...CLAUDE, aiModel: "claude-haiku-5-5", aiImageProvider: "gemini", aiImageApiKey: "g-owner" });
  const load = async (academy) => {
    Academy.findOne.mockResolvedValue(academy);
    return loadAcademyForAi(academy.academyId);
  };
  const byOwner = await load({ academyId: "a1", aiKeySource: "platform", aiImageProvider: "openai", aiImageApiKey: "sk-old" });
  expect(byOwner.aiImage).toEqual({ provider: "gemini", apiKey: "g-owner" });
  expect(byOwner).not.toHaveProperty("aiImageApiKey");
  const own = await load({ academyId: "a2", aiKeySource: "academy", ...CLAUDE, aiModel: "claude-haiku-5-5" });
  expect(own.aiImage).toEqual({ provider: "", apiKey: "" });
});
