import {
  formatAiChatCell,
  isAiChatRequiredMet,
  isAssessmentGradeChatPayload,
  parseAiChatSummary,
} from "./formAiChat";
import {
  canAuthorFormAiChat,
  canShowAlter,
  isAlterStudent,
  resolveAiRolePermission,
} from "./formAiPermission";

describe("formAiChat", () => {
  test("parse and required", () => {
    expect(parseAiChatSummary(null)).toBe(null);
    expect(
      isAiChatRequiredMet({
        sessionId: "s1",
        studentMessageCount: 1,
        messageCount: 2,
      })
    ).toBe(true);
    expect(
      isAiChatRequiredMet({
        sessionId: "s1",
        studentMessageCount: 0,
        messageCount: 0,
      })
    ).toBe(false);
  });

  test("formatAiChatCell", () => {
    expect(formatAiChatCell(null)).toBe("");
    expect(
      formatAiChatCell({
        sessionId: "s1",
        studentMessageCount: 3,
        messageCount: 6,
        lastMessagePreview: "좋아요",
      })
    ).toBe("대화 3턴 · 좋아요");
  });

  test("isAssessmentGradeChatPayload", () => {
    expect(isAssessmentGradeChatPayload(null)).toBe(false);
    expect(isAssessmentGradeChatPayload({ kind: "assessment-grade" })).toBe(
      false
    );
    expect(
      isAssessmentGradeChatPayload({
        kind: "assessment-grade",
        byField: { t1: { byRubric: { r1: { levelId: "l1" } } } },
      })
    ).toBe(true);
  });
});

describe("formAiPermission", () => {
  test("canAuthorFormAiChat requires teacher permission and AI on", () => {
    const school = {
      aiEnabled: true,
      academyFeatures: { aiEnabled: true },
      aiConfig: {
        permission: { teacher: true, student: false },
        skills: { chat: { libraryItemIds: [] } },
      },
    };
    const season = { aiSettings: { enabled: false, permission: { teacher: false, student: false } } };
    expect(canAuthorFormAiChat(school, season)).toBe(true);
    expect(
      canAuthorFormAiChat(
        { ...school, aiConfig: { ...school.aiConfig, permission: { teacher: false, student: false } } },
        season
      )
    ).toBe(false);
    expect(canAuthorFormAiChat({ ...school, aiEnabled: false }, season)).toBe(false);
  });

  test("resolveAiRolePermission uses school teacher Y even without skills", () => {
    expect(
      resolveAiRolePermission(
        { aiConfig: { permission: { teacher: true, student: false } } },
        { aiSettings: { permission: { teacher: false, student: false } } },
        "teacher"
      )
    ).toBe(true);
  });

  test("resolveAiRolePermission uses season when school has no skills", () => {
    expect(
      resolveAiRolePermission(
        { aiConfig: { permission: { teacher: false, student: false } } },
        { aiSettings: { permission: { teacher: true, student: false } } },
        "teacher"
      )
    ).toBe(true);
  });

  test("canShowAlter uses the school switch and school teacher Y, not the season switch", () => {
    const school = {
      aiEnabled: true,
      academyFeatures: { aiEnabled: true },
      aiConfig: { permission: { teacher: true, student: false } },
    };
    const season = {
      aiSettings: { enabled: false, permission: { teacher: false, student: false } },
    };
    expect(canShowAlter(school, season, { role: "teacher" })).toBe(true);
    expect(canShowAlter(school, season, { role: "student" })).toBe(false);
    expect(
      canShowAlter(
        { ...school, aiConfig: { permission: { teacher: true, student: true } } },
        season,
        { role: "student" }
      )
    ).toBe(false);
    expect(
      canShowAlter(school, season, { role: "student", auth: "admin" })
    ).toBe(true);
    expect(
      canShowAlter({ ...school, aiEnabled: false }, season, { role: "teacher" })
    ).toBe(false);
  });

  test("canShowAlter opens to students only with the academy student mode and student permission", () => {
    const season = { aiSettings: { enabled: false, permission: { teacher: true, student: false } } };
    const allowStudents = { permission: { teacher: true, student: true, exceptions: [] } };
    const school = (studentMode: boolean, aiConfig = allowStudents) => ({
      aiEnabled: true,
      academyFeatures: { aiEnabled: true, alterStudentModeEnabled: studentMode },
      aiConfig,
    });
    expect(canShowAlter(school(false), season, { role: "student" })).toBe(false);
    expect(canShowAlter(school(true), season, { role: "student", userId: "s1" })).toBe(true);
    expect(
      canShowAlter(school(true, { permission: { teacher: true, student: false, exceptions: [] } }), season, {
        role: "student",
      })
    ).toBe(false);
    expect(
      canShowAlter(
        school(true, {
          permission: { teacher: true, student: true, exceptions: [{ user: "s1", userId: "s1", isAllowed: false }] },
        }),
        season,
        { role: "student", userId: "s1" }
      )
    ).toBe(false);
  });

  test("a person with no season follows the role the server opened, unless the school or academy AI is off", () => {
    const school = { aiEnabled: true, academyFeatures: { aiEnabled: true }, aiRoleWithoutSeason: "member" as const };
    expect(canShowAlter(school, undefined, { role: undefined })).toBe(true);
    expect(canAuthorFormAiChat(school, undefined)).toBe(true);
    expect(canShowAlter({ ...school, aiRoleWithoutSeason: "" }, undefined, {})).toBe(false);
    expect(canShowAlter({ ...school, aiEnabled: false }, undefined, {})).toBe(false);
    expect(canShowAlter({ ...school, academyFeatures: { aiEnabled: false } }, undefined, {})).toBe(false);
    expect(canShowAlter(school, {}, { role: "student" })).toBe(false);
  });

  test("canShowAlter uses teacher exceptions", () => {
    const season = { aiSettings: { enabled: false } };
    const school = {
      aiEnabled: true,
      academyFeatures: { aiEnabled: true },
      aiConfig: {
        permission: {
          teacher: false,
          student: false,
          exceptions: [
            { user: "u1", userId: "tid", userName: "김교사", isAllowed: true },
            { user: "u2", userId: "deny", userName: "이교사", isAllowed: false },
          ],
        },
      },
    };
    expect(
      canShowAlter(school, season, { role: "teacher", userId: "u1" })
    ).toBe(true);
    expect(
      canShowAlter(
        {
          ...school,
          aiConfig: {
            permission: {
              teacher: true,
              student: false,
              exceptions: school.aiConfig.permission.exceptions,
            },
          },
        },
        season,
        { role: "teacher", userId: "u2" }
      )
    ).toBe(false);
  });

  test("isAlterStudent waits for the registration and never marks staff as students", () => {
    expect(isAlterStudent({ role: undefined, user: { auth: "member" } })).toBe(false);
    expect(isAlterStudent({ role: "teacher", user: { auth: "member" } })).toBe(false);
    expect(isAlterStudent({ role: "student", user: { auth: "member" } })).toBe(true);
    expect(isAlterStudent({ role: "student", user: { auth: "owner" } })).toBe(false);
    expect(isAlterStudent({ role: "student", user: { auth: "admin" } })).toBe(false);
  });
});
