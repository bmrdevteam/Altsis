import { aiPermissionOf, hasSchoolAiPermissionAuthority, hasSchoolSkillConfig, isAiRoleAllowed, isFormChatAllowed } from "../../src/services/aiPermission.js";

const schoolWith = (permission, skills) => ({ aiConfig: { permission, ...(skills ? { skills } : {}) } });
const seasonWith = (permission) => ({ aiSettings: { permission } });

describe("학교 AI 역할 권한", () => {
  test("스킬 설정은 스킬이 하나라도 있을 때만 있는 것이다", () => {
    expect(hasSchoolSkillConfig(null)).toBe(false);
    expect(hasSchoolSkillConfig({ aiConfig: { skills: {} } })).toBe(false);
    expect(hasSchoolSkillConfig({ aiConfig: { skills: { chat: { libraryItemIds: [] } } } })).toBe(true);
  });

  test("스킬이나 허용한 역할이 있으면 학교 설정이 예전 학기 권한보다 앞선다", () => {
    const season = seasonWith({ teacher: false, student: true });
    const withSkills = schoolWith({ teacher: true, student: false }, { chat: {} });
    expect(isAiRoleAllowed(withSkills, season, "teacher")).toBe(true);
    expect(isAiRoleAllowed(withSkills, season, "student")).toBe(false);
    expect(isAiRoleAllowed(schoolWith({ teacher: true }), season, "student")).toBe(false);
    expect(hasSchoolAiPermissionAuthority(schoolWith({ member: true }))).toBe(true);
  });

  test("학교 설정이 비어 있으면 예전 학기 권한을 따르고, 학기도 없으면 아무도 못 쓴다", () => {
    const empty = schoolWith({ teacher: false, student: false });
    expect(isAiRoleAllowed(empty, seasonWith({ teacher: true }), "teacher")).toBe(true);
    expect(aiPermissionOf(empty, null)).toEqual({});
    expect(isAiRoleAllowed(empty, null, "teacher")).toBe(false);
  });

  test("개인 예외가 역할보다 먼저다. id와 아이디 어느 쪽으로도 찾는다", () => {
    const exceptions = [
      { user: "u1", userId: "tid", isAllowed: true },
      { user: "u2", userId: "deny", isAllowed: false },
    ];
    expect(isAiRoleAllowed(schoolWith({ teacher: false, exceptions }), null, "teacher", { _id: "u1" })).toBe(true);
    expect(isAiRoleAllowed(schoolWith({ teacher: true, exceptions }), null, "teacher", { userId: "deny" })).toBe(false);
    expect(isAiRoleAllowed(schoolWith({ teacher: true, exceptions }), null, "teacher", {})).toBe(true);
  });
});

describe("활동 안의 AI 챗봇", () => {
  test("값이 없는 학교는 학생에게 열려 있고, 끄면 학생만 막힌다", () => {
    expect(isFormChatAllowed(schoolWith({ student: false }), "student")).toBe(true);
    expect(isFormChatAllowed(schoolWith({ formChat: true }), "student")).toBe(true);
    expect(isFormChatAllowed(schoolWith({ student: true, formChat: false }), "student")).toBe(false);
    expect(isFormChatAllowed(schoolWith({ formChat: false }), "teacher")).toBe(true);
    expect(isFormChatAllowed(schoolWith({ formChat: false }), null)).toBe(true);
  });

  test("예외 목록이 스위치보다 먼저다", () => {
    const exceptions = [
      { user: "u1", userId: "yes", isAllowed: true },
      { user: "u2", userId: "no", isAllowed: false },
    ];
    expect(isFormChatAllowed(schoolWith({ formChat: false, exceptions }), "student", { _id: "u1" })).toBe(true);
    expect(isFormChatAllowed(schoolWith({ formChat: true, exceptions }), "student", { userId: "no" })).toBe(false);
  });
});
