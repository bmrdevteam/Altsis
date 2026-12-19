/**
 * 초안 스킬 모델 등급(#2179). 학원 설정은 그대로 두고 그 실행기 한 번의 모델 호출 칸만 바꾸는지 본다.
 */
import fs from "node:fs";
import path from "node:path";
import { MODEL_TIERS, UPPER_MODEL, academyForTier, modelFault, upperTierOn, withModelTier } from "../../src/services/aiModelTier.js";
import { withAiRunOverride } from "../../src/services/aiRunOverride.js";
import { DRAFT_MODEL_TIERS } from "../../src/services/aiDrafts/registry.js";

const ACADEMY = { academyId: "alt", aiKeySource: "academy", aiProvider: "gemini", aiModel: "gemini-3.5-flash-lite", aiApiKey: "g-key" };
const RAW = { academyId: "alt", aiProvider: "gemini", aiApiKey: "g-key" };
const PLATFORM = { aiProvider: "openai", aiApiKey: "o-key" };
const deps = (over = {}) => ({ env: { ALTER_UPPER_TIER: "on" }, findAcademy: async () => RAW, platform: async () => PLATFORM, ...over });
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(process.cwd(), file), "utf8"));

describe("초안 스킬 모델 등급", () => {
  test("상위 모델은 관문 통과 목록에 있고 떨어진 목록에는 없다", () => {
    const admitted = readJson("src/alter/eval/models/admittedModels.json").admitted.map((one) => one.model);
    const rejected = readJson("src/alter/eval/models/rejectedModels.json").rejected.map((one) => one.model);
    expect(admitted).toContain(UPPER_MODEL);
    expect(rejected).not.toContain(UPPER_MODEL);
    expect(MODEL_TIERS).toEqual(["base", "upper"]);
    expect(DRAFT_MODEL_TIERS).toEqual(MODEL_TIERS);
  });

  test("기본은 꺼져 있고, 서버 스위치나 측정 회차 tier=upper일 때만 켜진다", async () => {
    expect(upperTierOn({})).toBe(false);
    expect(upperTierOn({ ALTER_UPPER_TIER: "on" })).toBe(true);
    expect(await withAiRunOverride({ tier: "upper" }, async () => upperTierOn({}))).toBe(true);
    const off = await academyForTier("upper", ACADEMY, "alt", deps({ env: {} }));
    expect(off).toEqual({ academy: ACADEMY, tier: "base" });
  });

  test("켜지면 상위 모델 키(소유자 기본 키)로 바꾸고 학원 객체는 건드리지 않는다", async () => {
    const picked = await academyForTier("upper", ACADEMY, "alt", deps());
    expect(picked.tier).toBe("upper");
    expect(picked.academy).toMatchObject({ aiProvider: "openai", aiModel: UPPER_MODEL, aiApiKey: "o-key", aiKeySource: "platform" });
    expect(ACADEMY.aiModel).toBe("gemini-3.5-flash-lite");
    expect((await academyForTier("base", ACADEMY, "alt", deps())).tier).toBe("base");
  });

  test("그 공급자 키가 없거나 측정이 모델을 정했으면 학원 모델 그대로", async () => {
    const noKey = await academyForTier("upper", ACADEMY, "alt", deps({ platform: async () => ({ aiProvider: "gemini", aiApiKey: "x" }) }));
    expect(noKey).toEqual({ academy: ACADEMY, tier: "base", reason: "NO_UPPER_KEY" });
    const fixed = await withAiRunOverride({ model: "gemini-3.5-flash-lite", tier: "upper" }, () => academyForTier("upper", ACADEMY, "alt", deps()));
    expect(fixed.reason).toBe("RUN_MODEL_FIXED");
  });

  test("상위 모델이 공급자 오류로 실패하면 학원 모델로 한 번 다시, 입력 오류는 그대로 던진다", async () => {
    const seen = [];
    const run = withModelTier("upper", async ({ academy }) => {
      seen.push(academy.aiModel);
      if (academy.aiModel === UPPER_MODEL) throw Object.assign(new Error("openai API error (429)"), { status: 429, apiMessage: "rate" });
      return { text: "초안" };
    }, deps());
    expect(await run({ academy: ACADEMY, academyId: "alt" })).toEqual({ text: "초안", modelTier: "base", modelTierReason: "UPPER_FAILED" });
    expect(seen).toEqual([UPPER_MODEL, "gemini-3.5-flash-lite"]);

    const bad = withModelTier("upper", async () => { throw Object.assign(new Error("입력"), { status: 400, code: "INVALID_INPUT" }); }, deps());
    await expect(bad({ academy: ACADEMY, academyId: "alt" })).rejects.toThrow("입력");
    expect(modelFault({ status: 400, code: "INVALID_INPUT" })).toBe(false);
    expect(modelFault({ status: 401, apiMessage: "" })).toBe(true);
  });

  test("base 등급 실행기는 감싸지 않는다", () => {
    const fn = async () => ({});
    expect(withModelTier("base", fn)).toBe(fn);
  });
});
