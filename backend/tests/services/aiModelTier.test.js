/**
 * 초안 스킬 모델 등급(#2179). 학원 모델이 기본이고, 그 모델보다 한 단계 위 모델로만 올린다.
 * 공급자와 키는 학원 것 그대로, 학원 설정도 그대로다.
 */
import fs from "node:fs";
import path from "node:path";
import { MODEL_TIERS, UPGRADES, academyForTier, modelFault, upgradeDailyAlt, upgradeFor, upperTierOn, withModelTier } from "../../src/services/aiModelTier.js";
import { providerOfModel, withAiRunOverride } from "../../src/services/aiRunOverride.js";
import { DRAFT_MODEL_TIERS } from "../../src/services/aiDrafts/registry.js";

const LUNA = { academyId: "bmr", aiKeySource: "academy", aiProvider: "openai", aiModel: "gpt-6-luna", aiApiKey: "o-key" };
const TABLE = { openai: { "gpt-6-luna": "gpt-6-better" } };
const ON = { env: { ALTER_UPPER_TIER: "on", ALTER_UPGRADE_DAILY_ALT: "20" }, table: TABLE, spentAlt: async () => 0 };
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(process.cwd(), file), "utf8"));

describe("초안 스킬 모델 등급", () => {
  test("승급 표의 모델은 관문 통과 목록에 같은 공급자로 있고, 같은 공급자 안에서만 올린다", () => {
    const admitted = readJson("src/alter/eval/models/admittedModels.json").admitted;
    const rejected = readJson("src/alter/eval/models/rejectedModels.json").rejected.map((one) => one.model);
    for (const [provider, pairs] of Object.entries(UPGRADES)) {
      for (const [from, to] of Object.entries(pairs)) {
        expect(admitted.some((one) => one.model === to && one.provider === provider)).toBe(true);
        expect(rejected).not.toContain(to);
        expect(providerOfModel(to)).toBe(providerOfModel(from));
      }
    }
    expect(MODEL_TIERS).toEqual(["base", "upper"]);
    expect(DRAFT_MODEL_TIERS).toEqual(MODEL_TIERS);
  });

  test("기본은 꺼져 있고, 서버 스위치나 측정 회차 tier=upper일 때만 켜진다", async () => {
    expect(upperTierOn({})).toBe(false);
    expect(upperTierOn({ ALTER_UPPER_TIER: "on" })).toBe(true);
    expect(await withAiRunOverride({ tier: "upper" }, async () => upperTierOn({}))).toBe(true);
    expect(await academyForTier("upper", LUNA, "bmr", { env: {}, table: TABLE })).toEqual({ academy: LUNA, tier: "base" });
  });

  test("켜지면 모델 이름만 승급 모델로 바꾸고 공급자·키·학원 객체는 그대로다", async () => {
    const picked = await academyForTier("upper", LUNA, "bmr", ON);
    expect(picked).toMatchObject({ tier: "upper", from: "gpt-6-luna" });
    expect(picked.academy).toEqual({ ...LUNA, aiModel: "gpt-6-better" });
    expect(LUNA.aiModel).toBe("gpt-6-luna");
    expect((await academyForTier("base", LUNA, "bmr", ON)).tier).toBe("base");
  });

  test("승급 대상이 없는 학원 모델은 그대로(NO_UPGRADE)", async () => {
    const gemini = { ...LUNA, aiProvider: "gemini", aiModel: "gemini-3.5-flash-lite" };
    expect(await academyForTier("upper", gemini, "bmr", ON)).toEqual({ academy: gemini, tier: "base", reason: "NO_UPGRADE" });
  });

  test("하루 승급 Alt 상한: 정하지 않았으면 올리지 않고, 다 쓰면 그날은 학원 모델", async () => {
    expect(upgradeDailyAlt({})).toBeNull();
    expect(upgradeDailyAlt({ ALTER_UPGRADE_DAILY_ALT: "0" })).toBeNull();
    expect(upgradeDailyAlt({ ALTER_UPGRADE_DAILY_ALT: "12.5" })).toBe(12.5);
    const noCap = await academyForTier("upper", LUNA, "bmr", { ...ON, env: { ALTER_UPPER_TIER: "on" } });
    expect(noCap.reason).toBe("NO_BUDGET");
    const seen = [];
    const spent = await academyForTier("upper", LUNA, "bmr", { ...ON, spentAlt: async (id, model) => { seen.push([id, model]); return 20; } });
    expect(spent).toEqual({ academy: LUNA, tier: "base", reason: "BUDGET_SPENT" });
    expect(seen).toEqual([["bmr", "gpt-6-better"]]);
    expect((await academyForTier("upper", LUNA, "bmr", { ...ON, spentAlt: async () => 19.9 })).tier).toBe("upper");
    // 측정 회차는 하루 측정 상한 안이라 승급 상한을 보지 않는다
    const measured = await withAiRunOverride({ tier: "upper" }, () => academyForTier("upper", LUNA, "bmr", { table: TABLE, env: {} }));
    expect(measured.tier).toBe("upper");
  });

  test("측정 회차 upper=로 후보를 잴 수 있고, 다른 공급자 모델은 받지 않는다", async () => {
    const trial = await withAiRunOverride({ tier: "upper", upper: "gpt-6-candidate" }, async () => academyForTier("upper", LUNA, "bmr", { table: {} }));
    expect(trial.academy.aiModel).toBe("gpt-6-candidate");
    const cross = await withAiRunOverride({ tier: "upper", upper: "claude-x" }, async () => upgradeFor("openai", "gpt-6-luna", {}));
    expect(cross).toBe("");
  });

  test("승급 모델이 공급자 오류로 실패하면 학원 모델로 한 번 다시, 입력 오류는 그대로 던진다", async () => {
    const seen = [];
    const run = withModelTier("upper", async ({ academy }) => {
      seen.push(academy.aiModel);
      if (academy.aiModel === "gpt-6-better") throw Object.assign(new Error("openai API error (404)"), { status: 404, apiMessage: "model" });
      return { text: "초안" };
    }, ON);
    expect(await run({ academy: LUNA, academyId: "bmr" })).toEqual({ text: "초안", modelTier: "base", modelTierReason: "UPPER_FAILED" });
    expect(seen).toEqual(["gpt-6-better", "gpt-6-luna"]);

    const bad = withModelTier("upper", async () => { throw Object.assign(new Error("입력"), { status: 400, code: "INVALID_INPUT" }); }, ON);
    await expect(bad({ academy: LUNA, academyId: "bmr" })).rejects.toThrow("입력");
    expect(modelFault({ status: 400, code: "INVALID_INPUT" })).toBe(false);
    expect(modelFault({ status: 401, apiMessage: "" })).toBe(true);
  });

  test("base 등급 실행기는 감싸지 않는다", () => {
    const fn = async () => ({});
    expect(withModelTier("base", fn)).toBe(fn);
  });
});
