import {
  ALTER_TABS,
  isAlterTab,
  isSettingsMenuVisible,
  parseSettingsTab,
  resolveSettingsTab,
} from "./settingsTab";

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

describe("언어 칸은 학원 스위치가 켜져 있을 때만", () => {
  test("꺼진 학원은 메뉴에 없고 주소로도 열리지 않는다", () => {
    expect(isSettingsMenuVisible("language", { languageEnabled: false })).toBe(false);
    expect(resolveSettingsTab("language", { languageEnabled: false })).toBe("user");
  });

  test("켜진 학원은 메뉴에 보이고 열린다", () => {
    expect(isSettingsMenuVisible("language", { languageEnabled: true })).toBe(true);
    expect(resolveSettingsTab("language", { languageEnabled: true })).toBe("language");
  });

  test("다른 칸은 스위치와 상관없다", () => {
    for (const languageEnabled of [true, false]) {
      expect(isSettingsMenuVisible("theme", { languageEnabled })).toBe(true);
      expect(resolveSettingsTab("theme", { languageEnabled })).toBe("theme");
      expect(resolveSettingsTab(null, { languageEnabled })).toBe("user");
    }
  });
});

test("학부모에게는 Alter 칸이 메뉴에 없고 주소로도 열리지 않는다", () => {
  for (const isParent of [true, false]) {
    expect(isSettingsMenuVisible("alter", { languageEnabled: false, isParent })).toBe(!isParent);
    expect(resolveSettingsTab("memory", { languageEnabled: false, isParent })).toBe(isParent ? "user" : "memory");
  }
});
