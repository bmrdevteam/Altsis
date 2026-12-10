import {
  ALTER_FEATURES,
  countEnabledFeatures,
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

  test("counts only strictly true flags", () => {
    const features = visibleAlterFeatures(false);
    expect(
      countEnabledFeatures(
        { webSearchEnabled: true, alterDmEnabled: "true" },
        features,
      ),
    ).toBe(1);
    expect(countEnabledFeatures(null, features)).toBe(0);
  });
});
