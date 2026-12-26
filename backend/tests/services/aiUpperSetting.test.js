/** 고급 모델 설정: 관리자 화면 값과 저장할 수 있는 값, 키를 고른 쪽의 설정이 쓰이는지 */
import { NO_UPPER_MODEL } from "../../src/constants/aiUpperModels.js";
import { resolveAcademyAiCredentials } from "../../src/services/aiCredentials.js";
import { isUpperSelection, upperSettingView } from "../../src/services/aiUpperSetting.js";

const HAIKU = { aiProvider: "anthropic", aiModel: "claude-haiku-5-5" };
const SONNET = { model: "claude-sonnet-5-6", name: "Claude Sonnet 5.6", rate: 40 };

describe("고급 모델 설정", () => {
  test("기본 모델과 후보를 배수와 함께 돌려주고, 정하지 않았으면 첫 후보가 골라져 있다", () => {
    expect(upperSettingView(HAIKU)).toEqual({ base: { model: "claude-haiku-5-5", name: "Claude Haiku 5.5", rate: 1 }, choices: [SONNET], selected: SONNET.model });
    expect(upperSettingView({ ...HAIKU, aiUpperModel: NO_UPPER_MODEL }).selected).toBe(NO_UPPER_MODEL);
  });

  test("후보가 없는 모델은 빈 목록이고 「쓰지 않음」이다", () => {
    for (const ai of [{ aiProvider: "openai", aiModel: "gpt-6-luna" }, { aiProvider: "gemini", aiModel: "gemini-3.5-flash-lite" }, { ...HAIKU, aiModel: SONNET.model }]) {
      expect(upperSettingView(ai)).toMatchObject({ choices: [], selected: NO_UPPER_MODEL });
    }
  });

  test("후보와 「쓰지 않음」만 저장할 수 있다", () => {
    const allowed = [SONNET.model, NO_UPPER_MODEL, "claude-opus-5-6", "", undefined].map((selected) => isUpperSelection(HAIKU, selected));
    expect(allowed).toEqual([true, true, false, false, false]);
  });

  test("자체 키는 학원의 선택을, 소유자 기본 키는 소유자의 선택을 쓴다", () => {
    const academy = { ...HAIKU, aiApiKey: "a", aiKeySource: "academy", aiUpperModel: "학원" };
    const platform = { ...HAIKU, aiApiKey: "p", aiUpperModel: "소유자" };
    expect(resolveAcademyAiCredentials(academy, platform).upperModel).toBe("학원");
    expect(resolveAcademyAiCredentials({ ...academy, aiKeySource: "platform" }, platform).upperModel).toBe("소유자");
  });
});
