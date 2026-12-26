/**
 * 초안 스킬 모델 등급(#2179). 학원 모델이 기본이고, 그 모델보다 한 단계 위 모델로만 올린다.
 * 공급자와 키는 학원 것 그대로, 학원 설정도 그대로다.
 */
import fs from "node:fs";
import path from "node:path";
import { MODEL_TIERS, academyForTier, modelFault, upgradeFor, upperTierOn, withModelTier, withPickedQuality } from "../../src/services/aiModelTier.js";
import { providerOfModel, withAiRunOverride } from "../../src/services/aiRunOverride.js";
import { runWithQuality, upperChoice } from "../../src/services/aiQuality.js";
import { ALT_RATES, altRateOf } from "../../src/constants/aiAltRates.js";
import { aiModelName } from "../../src/constants/aiModelNames.js";
import { UPPER_MODELS } from "../../src/constants/aiUpperModels.js";
import { DRAFT_MODEL_TIERS } from "../../src/services/aiDrafts/registry.js";

const LUNA = { academyId: "bmr", aiKeySource: "academy", aiProvider: "openai", aiModel: "gpt-6-luna", aiApiKey: "o-key" };
const TABLE = { openai: [{ model: "gpt-6-better", from: ["gpt-6-luna"] }, { model: "gpt-6-best", from: ["gpt-6-luna"] }] };
const HAIKU = { ...LUNA, aiProvider: "anthropic", aiModel: "claude-haiku-5-5" };
const ON = { table: TABLE };
const upper = (fn) => withPickedQuality("upper", fn);
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(process.cwd(), file), "utf8"));

describe("초안 스킬 모델 등급", () => {
  test("승급 표의 모델은 관문 통과 목록에 같은 공급자로 있고, 같은 공급자 안에서만 올린다", () => {
    const admitted = readJson("src/alter/eval/models/admittedModels.json").admitted;
    const rejected = readJson("src/alter/eval/models/rejectedModels.json").rejected.map((one) => one.model);
    for (const [provider, choices] of Object.entries(UPPER_MODELS)) {
      for (const { model, from } of choices) {
        expect(admitted.some((one) => one.model === model && one.provider === provider)).toBe(true);
        expect(rejected).not.toContain(model);
        expect(aiModelName(model)).not.toBe(model); // 화면에 보일 이름
        for (const base of from) {
          expect(ALT_RATES[model]).toBeGreaterThan(altRateOf(base)); // 배수가 없으면 사용량으로 제한되지 않는다
          expect(providerOfModel(model)).toBe(providerOfModel(base));
        }
      }
    }
    expect(MODEL_TIERS).toEqual(["base", "upper"]);
    expect(DRAFT_MODEL_TIERS).toEqual(MODEL_TIERS);
  });

  test("기본은 꺼져 있고, 사용자가 고급 모델을 고른 턴이나 측정 회차 tier=upper일 때만 켜진다", async () => {
    expect(upperTierOn()).toBe(false);
    expect(await upper(async () => upperTierOn())).toBe(true);
    expect(await withPickedQuality("base", async () => upperTierOn())).toBe(false);
    expect(await withAiRunOverride({ tier: "upper" }, async () => upperTierOn())).toBe(true);
    expect(await academyForTier("upper", LUNA, "bmr", ON)).toEqual({ academy: LUNA, tier: "base" });
  });

  test("켜지면 모델 이름만 승급 모델로 바꾸고 공급자·키·학원 객체는 그대로다", async () => {
    const picked = await upper(() => academyForTier("upper", LUNA, "bmr", ON));
    expect(picked).toMatchObject({ tier: "upper", from: "gpt-6-luna" });
    expect(picked.academy).toEqual({ ...LUNA, aiModel: "gpt-6-better" });
    expect(LUNA.aiModel).toBe("gpt-6-luna");
    expect((await upper(() => academyForTier("base", LUNA, "bmr", ON))).tier).toBe("base");
  });

  test("설정에서 고른 고급 모델을 쓰고, 정하지 않았으면 첫 후보, 「쓰지 않음」이면 올리지 않는다", async () => {
    const pick = (aiUpperModel) => upgradeFor({ ...LUNA, aiUpperModel }, TABLE);
    expect([pick("gpt-6-best"), pick(undefined), pick(""), pick("없어진 후보"), pick("none")]).toEqual(["gpt-6-best", "gpt-6-better", "gpt-6-better", "gpt-6-better", ""]);
    expect(await upperChoice({ academyId: "bmr", user: {} }, { load: async () => ({ ...HAIKU, aiUpperModel: "none" }), roleOf: async () => "teacher" })).toBeNull();
  });

  test("승급 대상이 없는 학원 모델은 그대로(NO_UPGRADE)", async () => {
    const gemini = { ...LUNA, aiProvider: "gemini", aiModel: "gemini-3.5-flash-lite" };
    expect(await upper(() => academyForTier("upper", gemini, "bmr", ON))).toEqual({ academy: gemini, tier: "base", reason: "NO_UPGRADE" });
  });

  test("사용 한도가 턴 도중에 찼으면 학원 모델로 만든다. 측정 회차는 한도를 보지 않는다", async () => {
    const user = { _id: "u1" };
    const spent = { ...ON, user, hasQuota: async () => false };
    expect(await upper(() => academyForTier("upper", LUNA, "bmr", spent))).toEqual({ academy: LUNA, tier: "base", reason: "QUOTA_SPENT" });
    expect((await upper(() => academyForTier("upper", LUNA, "bmr", { ...spent, hasQuota: async () => true }))).tier).toBe("upper");
    expect((await withAiRunOverride({ tier: "upper" }, () => academyForTier("upper", LUNA, "bmr", spent))).tier).toBe("upper");
  });

  test("고를 수 있는 고급 모델은 승급 대상이 있는 학원의 교사·관리자에게만 있고, 학생이 보낸 값은 기본으로 돈다", async () => {
    const as = (role) => ({ load: async () => HAIKU, roleOf: async () => role });
    expect(await upperChoice({ academyId: "bmr", user: {} }, as("teacher"))).toEqual({ name: "Claude Sonnet 5.6", baseName: "Claude Haiku 5.5" }); // 배수는 싣지 않는다
    expect(await upperChoice({ academyId: "bmr", user: {} }, { ...as("teacher"), load: async () => LUNA })).toBeNull();
    expect(await upperChoice({ academyId: "bmr", user: {} }, as("student"))).toBeNull();
    const run = (role, quality) => runWithQuality({ academyId: "bmr", user: {}, quality }, async () => upperTierOn(), as(role));
    expect([await run("teacher", "upper"), await run("student", "upper"), await run("teacher", undefined)]).toEqual([true, false, false]);
  });

  test("측정 회차 upper=로 후보를 잴 수 있고, 다른 공급자 모델은 받지 않는다", async () => {
    const trial = await withAiRunOverride({ tier: "upper", upper: "gpt-6-candidate" }, async () => academyForTier("upper", LUNA, "bmr", { table: {} }));
    expect(trial.academy.aiModel).toBe("gpt-6-candidate");
    const cross = await withAiRunOverride({ tier: "upper", upper: "claude-x" }, async () => upgradeFor(LUNA, {}));
    expect(cross).toBe("");
  });

  test("승급 모델이 공급자 오류로 실패하면 학원 모델로 한 번 다시, 입력 오류는 그대로 던진다", async () => {
    const seen = [];
    const run = withModelTier("upper", async ({ academy }) => {
      seen.push(academy.aiModel);
      if (academy.aiModel === "gpt-6-better") throw Object.assign(new Error("openai API error (404)"), { status: 404, apiMessage: "model" });
      return { text: "초안" };
    }, ON);
    expect(await upper(() => run({ academy: LUNA, academyId: "bmr" }))).toEqual({ text: "초안", modelTier: "base", modelTierReason: "UPPER_FAILED" });
    expect(seen).toEqual(["gpt-6-better", "gpt-6-luna"]);

    const bad = withModelTier("upper", async () => { throw Object.assign(new Error("입력"), { status: 400, code: "INVALID_INPUT" }); }, ON);
    await expect(upper(() => bad({ academy: LUNA, academyId: "bmr" }))).rejects.toThrow("입력");
    expect(modelFault({ status: 400, code: "INVALID_INPUT" })).toBe(false);
    expect(modelFault({ status: 401, apiMessage: "" })).toBe(true);
  });

  test("base 등급 실행기는 감싸지 않는다", () => {
    const fn = async () => ({});
    expect(withModelTier("base", fn)).toBe(fn);
  });
});
