import {
  formatAiChatCell,
  isAiChatRequiredMet,
  isAssessmentGradeChatPayload,
  markWithoutAi,
  parseAiChatSummary,
} from "./formAiChat";
import {
  canAuthorFormAiChat,
  canShowAlter,
  canUseFormAiChat,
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

  test("챗봇이 닫힌 학생의 답은 「AI 없이 함」으로 남고, 나눈 대화가 있으면 그대로 둔다", () => {
    const chat = { sessionId: "s1", studentMessageCount: 1, messageCount: 2 };
    const fields = [
      { _id: "a", type: "aiChat", permission: "respondent" },
      { _id: "b", type: "aiChat", permission: "respondent" },
      { _id: "t", type: "text", permission: "respondent" },
    ];
    const marked = markWithoutAi(fields, { b: chat, t: "글" });
    expect(marked).toEqual({ a: { withoutAi: true }, b: chat, t: "글" });
    expect(formatAiChatCell(marked.a)).toBe("AI 없이 함");
    expect(isAiChatRequiredMet(marked.a)).toBe(false);
  });

  test("isAssessmentGradeChatPayload", () => {
    expect(isAssessmentGradeChatPayload(null)).toBe(false);
    expect(isAssessmentGradeChatPayload({ kind: "assessment-grade" })).toBe(
      false
    );
    expect(
      isAssessmentGradeChatPayload({
        kind: "assessment-grade",
        byField: { t1: { byRubric: { r1: { comment: "근거를 더 적어요" } } } },
      })
    ).toBe(true);
  });
});

describe("보관 기간이 지나 지운 대화", () => {
  const expired = { expiredAt: "2026-12-31T00:00:00.000Z", studentMessageCount: 3 };

  test("필수여도 다시 낼 수 있고, 챗봇이 닫혀도 「AI 없이 함」으로 바꾸지 않는다", () => {
    expect(isAiChatRequiredMet(expired)).toBe(true);
    const data = { q1: expired };
    expect(markWithoutAi([{ _id: "q1", type: "aiChat", permission: "respondent" }], data)).toEqual(data);
  });

  test("기록에는 지운 대화라고 보인다", () => {
    expect(formatAiChatCell(expired)).toBe("보관 기간이 지나 지운 대화");
  });
});

describe("formAiPermission", () => {
  test("canUseFormAiChat: 값이 없으면 열림, 끄면 학생만 닫힘, 예외가 먼저", () => {
    const school = (permission: any, rest = {}) => ({ aiConfig: { permission }, ...rest }) as any;
    expect(canUseFormAiChat(school({ student: false }), "student", "u1")).toBe(true);
    expect(canUseFormAiChat(school({ formChat: false }), "student", "u1")).toBe(false);
    expect(canUseFormAiChat(school({ formChat: false }), "teacher", "u1")).toBe(true);
    const deny = [{ user: "u1", userId: "id", isAllowed: false }];
    expect(canUseFormAiChat(school({ formChat: true, exceptions: deny }), "student", "u1")).toBe(false);
    expect(canUseFormAiChat(school({}, { aiEnabled: false }), "teacher", "u1")).toBe(false);
  });

  test("테스트용 AI를 쓰는 학원에서는 학생에게 챗봇과 Alter가 모두 닫힌다", () => {
    const school = {
      academyFeatures: { studentAiClosed: true, alterStudentModeEnabled: true },
      aiConfig: { permission: { teacher: true, student: true, exceptions: [{ user: "u1", userId: "id", isAllowed: true }] } },
    } as any;
    expect(canUseFormAiChat(school, "student", "u1")).toBe(false);
    expect(canUseFormAiChat(school, "teacher", "t1")).toBe(true);
    expect(canShowAlter(school, null, { role: "student", userId: "u1" })).toBe(false);
    expect(canShowAlter(school, null, { role: "teacher", userId: "t1" })).toBe(true);
  });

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
    const at = (schoolAuth: "manager" | "member") => [{ school: "s1", schoolAuth }];
    expect(isAlterStudent({ role: "student", user: { auth: "member", schools: at("manager") }, schoolId: "s1" })).toBe(false);
    expect(isAlterStudent({ role: "student", user: { auth: "manager", schools: at("member") }, schoolId: "s1" })).toBe(true);
  });
});
