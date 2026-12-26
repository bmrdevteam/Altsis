/**
 * 고급 모델: 고른 턴은 통째로 고급 모델로 돈다. 공급자와 키는 학원 것 그대로, 학원 설정도 그대로다.
 */
import fs from "node:fs";
import path from "node:path";
import { upgradeFor, upperTierOn, withPickedQuality, withTurnModel } from "../../src/services/aiModelTier.js";
import { providerOfModel, withAiRunOverride } from "../../src/services/aiRunOverride.js";
import { upperChoice } from "../../src/services/aiQuality.js";
import { ALT_RATES, altRateOf } from "../../src/constants/aiAltRates.js";
import { aiModelName } from "../../src/constants/aiModelNames.js";
import { UPPER_MODELS } from "../../src/constants/aiUpperModels.js";

const LUNA = { academyId: "bmr", aiKeySource: "academy", aiProvider: "openai", aiModel: "gpt-6-luna", aiApiKey: "o-key" };
const TABLE = { openai: [{ model: "gpt-6-better", from: ["gpt-6-luna"] }, { model: "gpt-6-best", from: ["gpt-6-luna"] }] };
const HAIKU = { ...LUNA, aiProvider: "anthropic", aiModel: "claude-haiku-5-5" };
const upper = (fn) => withPickedQuality("upper", fn);
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(process.cwd(), file), "utf8"));

describe("고급 모델", () => {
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
  });

  test("기본은 꺼져 있고, 사용자가 고급 모델을 고른 턴이나 측정 회차 tier=upper일 때만 켜진다", async () => {
    expect(upperTierOn()).toBe(false);
    expect(await upper(async () => upperTierOn())).toBe(true);
    expect(await withPickedQuality("base", async () => upperTierOn())).toBe(false);
    expect(await withAiRunOverride({ tier: "upper" }, async () => upperTierOn())).toBe(true);
    expect(withTurnModel(LUNA, TABLE)).toBe(LUNA);
  });

  test("고르면 모델 이름만 고급 모델로 바꾸고 공급자·키·학원 객체는 그대로다. 고를 모델이 없으면 그대로", async () => {
    expect(await upper(async () => withTurnModel(LUNA, TABLE))).toEqual({ ...LUNA, aiModel: "gpt-6-better" });
    expect(LUNA.aiModel).toBe("gpt-6-luna");
    expect(await upper(async () => withTurnModel(HAIKU))).toMatchObject({ aiModel: "claude-sonnet-5-6", aiApiKey: "o-key" });
    const gemini = { ...LUNA, aiProvider: "gemini", aiModel: "gemini-3.5-flash-lite" };
    expect(await upper(async () => withTurnModel(gemini, TABLE))).toBe(gemini);
  });

  test("설정에서 고른 고급 모델을 쓰고, 정하지 않았으면 첫 후보, 「쓰지 않음」이면 올리지 않는다", async () => {
    const pick = (aiUpperModel) => upgradeFor({ ...LUNA, aiUpperModel }, TABLE);
    expect([pick("gpt-6-best"), pick(undefined), pick(""), pick("없어진 후보"), pick("none")]).toEqual(["gpt-6-best", "gpt-6-better", "gpt-6-better", "gpt-6-better", ""]);
    expect(await upperChoice("bmr", { load: async () => ({ ...HAIKU, aiUpperModel: "none" }) })).toBeNull();
  });

  test("고를 모델이 있는 학원이면 이름을 알려 준다. 배수는 싣지 않는다", async () => {
    expect(await upperChoice("bmr", { load: async () => HAIKU })).toEqual({ name: "Claude Sonnet 5.6", baseName: "Claude Haiku 5.5" });
    expect(await upperChoice("bmr", { load: async () => LUNA })).toBeNull();
  });

  test("측정 회차 upper=로 후보를 잴 수 있고, 다른 공급자 모델은 받지 않는다", async () => {
    const trial = await withAiRunOverride({ tier: "upper", upper: "gpt-6-candidate" }, async () => withTurnModel(LUNA, {}));
    expect(trial.aiModel).toBe("gpt-6-candidate");
    expect(await withAiRunOverride({ tier: "upper", upper: "claude-x" }, async () => upgradeFor(LUNA, {}))).toBe("");
  });
});
