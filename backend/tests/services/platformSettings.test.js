const mock_findOneMock = jest.fn();
const mock_updateOneMock = jest.fn();

jest.mock("../../src/models/PlatformSetting.js", () => ({
  PLATFORM_SETTING_KEY: "default",
  PlatformSetting: {
    findOne: (...args) => mock_findOneMock(...args),
    updateOne: (...args) => mock_updateOneMock(...args),
  },
}));

import {
  clearPlatformSettingsCache,
  getPlatformSettings,
  isPlatformSmtpConfigured,
  maskSecret,
  platformAvailabilityView,
  platformPublicView,
  savePlatformAi,
} from "../../src/services/platformSettings.js";

const stored = {
  aiProvider: "openai",
  aiModel: "gpt-4o-mini",
  aiApiKey: "sk-abcdefghijklmnop",
  emailSmtp: {
    host: "smtp.altsis.org",
    port: 465,
    secure: true,
    user: "noreply@altsis.org",
    pass: "top-secret",
    from: "Altsis <noreply@altsis.org>",
  },
};

const mockFind = (doc) =>
  mock_findOneMock.mockReturnValue({
    select: () => ({ lean: () => Promise.resolve(doc) }),
  });

beforeEach(() => {
  clearPlatformSettingsCache();
});

describe("maskSecret", () => {
  test("keeps only the ends", () => {
    expect(maskSecret("sk-abcdefghijklmnop")).toBe("sk-a••••mnop");
    expect(maskSecret("short")).toBe("••••");
    expect(maskSecret("")).toBeNull();
    expect(maskSecret(undefined)).toBeNull();
  });
});

describe("views never leak secrets", () => {
  test("platformPublicView masks the key and drops the SMTP password", () => {
    const view = platformPublicView(stored);
    const json = JSON.stringify(view);
    expect(json).not.toContain("sk-abcdefghijklmnop");
    expect(json).not.toContain("top-secret");
    expect(view.ai).toMatchObject({
      configured: true,
      provider: "openai",
      model: "gpt-4o-mini",
    });
    expect(view.email).toMatchObject({
      configured: true,
      host: "smtp.altsis.org",
      port: 465,
      secure: true,
    });
  });

  test("platformAvailabilityView exposes only availability to academy admins", () => {
    const view = platformAvailabilityView(stored);
    expect(view).toEqual({
      ai: { available: true, provider: "openai", model: "gpt-4o-mini" },
      email: { available: true },
    });
    expect(JSON.stringify(view)).not.toContain("altsis.org");
  });

  test("unconfigured settings report not available", () => {
    expect(platformAvailabilityView({ aiProvider: "openai" })).toEqual({
      ai: { available: false, provider: null, model: null },
      email: { available: false },
    });
    expect(isPlatformSmtpConfigured({ host: "h", user: "u" })).toBe(false);
  });
});

describe("getPlatformSettings", () => {
  test("defaults when nothing is stored", async () => {
    mockFind(null);
    await expect(getPlatformSettings()).resolves.toEqual({
      aiProvider: "openai",
      aiModel: "",
      aiImageProvider: "",
      aiImageApiKey: "",
      aiApiKey: "",
      emailSmtp: null,
    });
  });

  test("caches reads and clears the cache on save", async () => {
    mockFind(stored);
    await getPlatformSettings();
    await getPlatformSettings();
    expect(mock_findOneMock).toHaveBeenCalledTimes(1);

    mock_updateOneMock.mockResolvedValue({});
    await savePlatformAi({ model: "gpt-5.6-luna" });
    expect(mock_updateOneMock).toHaveBeenCalledWith(
      { key: "default" },
      { $set: { aiModel: "gpt-5.6-luna" }, $setOnInsert: { key: "default" } },
      { upsert: true }
    );
    expect(mock_findOneMock).toHaveBeenCalledTimes(2);
  });

  test("clearing the AI key unsets only the key", async () => {
    mockFind(stored);
    mock_updateOneMock.mockResolvedValue({});
    await savePlatformAi({ clear: true });
    expect(mock_updateOneMock.mock.calls[0][1]).toEqual({
      $unset: { aiApiKey: 1 },
      $setOnInsert: { key: "default" },
    });
  });
});
