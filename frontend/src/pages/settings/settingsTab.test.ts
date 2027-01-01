import {
  accountSectionOf,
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

describe("사용자 정보로 합친 칸", () => {
  test("옛 주소는 사용자 정보의 그 묶음으로 열린다", () => {
    const old = { social: "login", security: "login", school: "school", language: "language" };
    Object.entries(old).forEach(([tab, section]) => {
      expect(parseSettingsTab(tab)).toBe("user");
      expect(resolveSettingsTab(tab, {})).toBe("user");
      expect(accountSectionOf(tab)).toBe(section);
    });
  });

  test("다른 주소는 묶음을 가리키지 않는다", () => {
    [null, undefined, "", "user", "theme", "memory", "toString"].forEach((tab) => {
      expect(accountSectionOf(tab)).toBeNull();
    });
  });
});

test("학부모에게는 Alter 칸이 메뉴에 없고 주소로도 열리지 않는다", () => {
  for (const isParent of [true, false]) {
    expect(isSettingsMenuVisible("alter", { isParent })).toBe(!isParent);
    expect(isSettingsMenuVisible("theme", { isParent })).toBe(true);
    expect(resolveSettingsTab("memory", { isParent })).toBe(isParent ? "user" : "memory");
  }
});

test("학생에게도 Alter 칸이 없다. 학교 관리자는 학생 등록이 있어도 보인다", () => {
  expect(isSettingsMenuVisible("alter", { isStudent: true })).toBe(false);
  expect(resolveSettingsTab("routine", { isStudent: true })).toBe("user");
});

test("소속 학교가 없는 계정에도 Alter 칸이 없고, 사용자 정보는 열린다", () => {
  expect(isSettingsMenuVisible("alter", { noSchool: true })).toBe(false);
  expect(resolveSettingsTab("memory", { noSchool: true })).toBe("user");
  expect(isSettingsMenuVisible("user", { noSchool: true })).toBe(true);
});
