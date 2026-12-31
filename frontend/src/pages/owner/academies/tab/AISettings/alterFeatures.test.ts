import {
  ALTER_FEATURES,
  isFeatureOn,
  visibleAlterFeatures,
} from "./alterFeatures";

describe("alter feature toggles", () => {
  test("fields are unique and every feature has copy for both directions", () => {
    const fields = ALTER_FEATURES.map((f) => f.field);
    expect(new Set(fields).size).toBe(fields.length);
    ALTER_FEATURES.forEach((f) => {
      expect(
        f.label && f.icon && f.hint && f.confirmOn && f.confirmOff,
      ).toBeTruthy();
    });
  });

  test("에이전트는 저장하지 않은 학원에서 켜져 있고, 나머지는 꺼져 있다", () => {
    expect(ALTER_FEATURES.filter((f) => isFeatureOn({}, f)).map((f) => f.field)).toEqual(["alterAgentEnabled"]);
    expect(ALTER_FEATURES.some((f) => isFeatureOn({ [f.field]: false }, f))).toBe(false);
  });

  test("owner-only features are hidden on the admin plan page", () => {
    expect(
      visibleAlterFeatures(false).some(
        (f) => f.field === "alterExternalMcpEnabled",
      ),
    ).toBe(false);
    expect(
      visibleAlterFeatures(true).some(
        (f) => f.field === "alterExternalMcpEnabled",
      ),
    ).toBe(true);
  });
});
