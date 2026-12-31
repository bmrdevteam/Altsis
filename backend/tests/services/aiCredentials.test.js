const mock_findOneMock = jest.fn();
const mock_getPlatformSettingsMock = jest.fn();
const mock_persistCtrlUsageMonthMock = jest.fn();

jest.mock("../../src/models/Academy.js", () => ({
  Academy: { findOne: (...args) => mock_findOneMock(...args) },
}));
jest.mock("../../src/services/platformSettings.js", () => ({
  getPlatformSettings: (...args) => mock_getPlatformSettingsMock(...args),
}));
jest.mock("../../src/services/entitlement.js", () => ({
  persistCtrlUsageMonth: (...args) => mock_persistCtrlUsageMonthMock(...args),
}));

import {
  isStudentAiClosed,
  isValidAiKeySource,
  loadAcademyForAi,
  resolveAcademyAiCredentials,
  resolveAiKeySource,
} from "../../src/services/aiCredentials.js";

const platform = {
  aiProvider: "anthropic",
  aiModel: "claude-sonnet-4-5",
  aiApiKey: "sk-platform",
};

describe("resolveAiKeySource", () => {
  test("uses the stored choice when valid", () => {
    expect(resolveAiKeySource({ aiKeySource: "platform", aiApiKey: "k" })).toBe(
      "platform"
    );
    expect(resolveAiKeySource({ aiKeySource: "academy" })).toBe("academy");
  });

  test("legacy academies with their own key keep using it", () => {
    expect(resolveAiKeySource({ aiApiKey: "sk-own" })).toBe("academy");
  });

  test("academies without a key fall back to the platform", () => {
    expect(resolveAiKeySource({})).toBe("platform");
    expect(resolveAiKeySource(null)).toBe("platform");
    expect(resolveAiKeySource({ aiKeySource: "bogus" })).toBe("platform");
  });

  test("isValidAiKeySource", () => {
    expect(isValidAiKeySource("platform")).toBe(true);
    expect(isValidAiKeySource("academy")).toBe(true);
    expect(isValidAiKeySource("other")).toBe(false);
    expect(isValidAiKeySource(undefined)).toBe(false);
  });
});

describe("resolveAcademyAiCredentials", () => {
  test("academy source uses the academy key, provider and model", () => {
    expect(
      resolveAcademyAiCredentials(
        {
          aiKeySource: "academy",
          aiApiKey: "sk-own",
          aiProvider: "openai",
          aiModel: "gpt-4o-mini",
        },
        platform
      )
    ).toEqual({
      source: "academy",
      apiKey: "sk-own",
      provider: "openai",
      model: "gpt-4o-mini",
    });
  });

  test("platform source ignores the academy provider/model", () => {
    expect(
      resolveAcademyAiCredentials(
        { aiKeySource: "platform", aiProvider: "gemini", aiModel: "x" },
        platform
      )
    ).toEqual({
      source: "platform",
      apiKey: "sk-platform",
      provider: "anthropic",
      model: "claude-sonnet-4-5",
    });
  });

  test("platform source with no platform key yields no key", () => {
    const creds = resolveAcademyAiCredentials({}, { aiProvider: "openai" });
    expect(creds.apiKey).toBeNull();
    expect(creds.model).toBeUndefined();
  });

  test("academy source without its own key yields no key", () => {
    expect(
      resolveAcademyAiCredentials({ aiKeySource: "academy" }, platform).apiKey
    ).toBeNull();
  });
});

describe("loadAcademyForAi", () => {
  test("returns null when the academy is missing", async () => {
    mock_findOneMock.mockResolvedValue(null);
    await expect(loadAcademyForAi("none")).resolves.toBeNull();
  });

  test("returns a plain object with platform credentials, never mutating the doc", async () => {
    const save = jest.fn();
    const doc = {
      academyId: "acad",
      aiEnabled: true,
      aiProvider: "gemini",
      aiModel: "gemini-3.6-flash",
      save,
      toObject() {
        return {
          academyId: this.academyId,
          aiEnabled: this.aiEnabled,
          aiProvider: this.aiProvider,
          aiModel: this.aiModel,
        };
      },
    };
    mock_findOneMock.mockResolvedValue(doc);
    mock_getPlatformSettingsMock.mockResolvedValue(platform);

    const academy = await loadAcademyForAi("acad");

    expect(mock_persistCtrlUsageMonthMock).toHaveBeenCalledWith(doc);
    expect(academy).toMatchObject({
      academyId: "acad",
      aiKeySource: "platform",
      aiApiKey: "sk-platform",
      aiProvider: "anthropic",
      aiModel: "claude-sonnet-4-5",
    });
    expect(typeof academy.save).toBe("undefined");
    expect(doc.aiApiKey).toBeUndefined();
    expect(doc.aiProvider).toBe("gemini");
    expect(save).not.toHaveBeenCalled();
  });
});

describe("학생에게 AI를 닫는 학원", () => {
  const gemini = { aiKeySource: "academy", aiApiKey: "k", aiProvider: "gemini" };

  test("지금 쓰는 제공자가 테스트용일 때만 닫는다", () => {
    expect(isStudentAiClosed(gemini, platform)).toBe(true);
    expect(isStudentAiClosed({ ...gemini, aiProvider: "openai" }, platform)).toBe(false);
    // 제공자 없이 키만 저장한 예전 학원은 Gemini다(aiProvider.js resolveProvider).
    expect(isStudentAiClosed({ aiApiKey: "k" }, platform)).toBe(true);
  });

  test("소유자 기본 키를 쓰는 학원은 저장해 둔 자체 제공자를 보지 않는다", () => {
    expect(isStudentAiClosed({ ...gemini, aiKeySource: "platform" }, platform)).toBe(false);
    expect(isStudentAiClosed({ aiKeySource: "platform" }, { ...platform, aiProvider: "gemini" })).toBe(true);
  });
});
