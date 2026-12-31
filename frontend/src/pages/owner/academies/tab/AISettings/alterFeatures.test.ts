import {
  ALTER_FEATURES,
  isFeatureOn,
  needsOwnerToTurnOn,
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

  // 서버 backend/src/services/academyAiFlags.js ADMIN_ON과 같아야 한다. 다르면 스위치를 눌렀을 때 「권한이 없습니다」가 뜬다.
  test("아카데미 관리자가 다시 켤 수 있는 기능", () => {
    expect(ALTER_FEATURES.filter((f) => !needsOwnerToTurnOn(f, false)).map((f) => f.field)).toEqual(["alterAgentEnabled", "alterEventTriggersEnabled", "imageGenEnabled"]);
    expect(ALTER_FEATURES.some((f) => needsOwnerToTurnOn(f, true))).toBe(false);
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
