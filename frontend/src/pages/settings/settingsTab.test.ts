import { ALTER_TABS, isAlterTab, parseSettingsTab } from "./settingsTab";

describe("parseSettingsTab", () => {
  test("accepts known tabs", () => {
    expect(parseSettingsTab("notification")).toBe("notification");
    expect(parseSettingsTab("routine")).toBe("routine");
    expect(parseSettingsTab("memory")).toBe("memory");
    expect(parseSettingsTab("theme")).toBe("theme");
    expect(parseSettingsTab("app")).toBe("app");
  });

  test("falls back to user", () => {
    expect(parseSettingsTab(null)).toBe("user");
    expect(parseSettingsTab(undefined)).toBe("user");
    expect(parseSettingsTab("")).toBe("user");
    expect(parseSettingsTab("install")).toBe("user");
    expect(parseSettingsTab("../secret")).toBe("user");
  });
});

describe("isAlterTab", () => {
  test("Alter 칸은 모두 설정 칸으로도 열린다", () => {
    ALTER_TABS.forEach((tab) => {
      expect(isAlterTab(tab)).toBe(true);
      expect(parseSettingsTab(tab)).toBe(tab);
    });
  });

  test("Alter 칸이 아니면 거른다", () => {
    expect(isAlterTab("user")).toBe(false);
    expect(isAlterTab("notification")).toBe(false);
    expect(isAlterTab("")).toBe(false);
    expect(isAlterTab(null)).toBe(false);
    expect(isAlterTab(undefined)).toBe(false);
  });
});
