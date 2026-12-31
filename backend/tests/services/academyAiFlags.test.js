import { applyAcademyAiFlags } from "../../src/services/academyAiFlags.js";

describe("academy AI flags", () => {
  test("web search stays off unless an owner sets it, and that body does not flip AI", () => {
    const owner = { aiEnabled: true, alterEventTriggersEnabled: false, webSearchEnabled: false };
    applyAcademyAiFlags(owner, { webSearchEnabled: true }, { owner: true });
    expect(owner.webSearchEnabled).toBe(true);
    expect(owner.aiEnabled).toBe(true);

    const toggle = { aiEnabled: true, webSearchEnabled: false };
    applyAcademyAiFlags(toggle, {}, { owner: true });
    expect(toggle.aiEnabled).toBe(false);

    const admin = { aiEnabled: true, alterEventTriggersEnabled: false, webSearchEnabled: false };
    const denied = applyAcademyAiFlags(admin, { webSearchEnabled: true }, { owner: false });
    expect(denied.status).toBe(403);
    expect(admin.webSearchEnabled).toBe(false);

    const events = { aiEnabled: true, alterEventTriggersEnabled: false, webSearchEnabled: false };
    const applied = applyAcademyAiFlags(events, { alterEventTriggersEnabled: true }, { owner: false });
    expect(applied.flagsOnly).toBe(true);
    expect(events.alterEventTriggersEnabled).toBe(true);
    expect(events.webSearchEnabled).toBe(false);

    const ownerImage = { aiEnabled: true, imageGenEnabled: false };
    applyAcademyAiFlags(ownerImage, { imageGenEnabled: true }, { owner: true });
    expect(ownerImage.imageGenEnabled).toBe(true);
    expect(ownerImage.aiEnabled).toBe(true);

    const both = { aiEnabled: true, webSearchEnabled: false, imageGenEnabled: true, alterEventTriggersEnabled: false };
    const bundled = applyAcademyAiFlags(
      both,
      { alterEventTriggersEnabled: true, webSearchEnabled: true },
      { owner: false }
    );
    expect(bundled.status).toBe(403);
    expect(both.alterEventTriggersEnabled).toBe(false);
    expect(both.webSearchEnabled).toBe(false);

    const malformed = { aiEnabled: true, webSearchEnabled: false, imageGenEnabled: false };
    applyAcademyAiFlags(malformed, { webSearchEnabled: "true", imageGenEnabled: 1 }, { owner: true });
    expect(malformed.webSearchEnabled).toBe(false);
    expect(malformed.imageGenEnabled).toBe(false);
    expect(malformed.aiEnabled).toBe(true);

    const pair = { aiEnabled: false, webSearchEnabled: false, imageGenEnabled: false };
    applyAcademyAiFlags(pair, { webSearchEnabled: true, imageGenEnabled: false }, { owner: true });
    expect(pair).toMatchObject({ aiEnabled: false, webSearchEnabled: true, imageGenEnabled: false });
  });

  test("아카데미 관리자는 에이전트와 이미지 생성을 켜고 끈다", () => {
    const academy = { aiEnabled: true, imageGenEnabled: true };
    ["imageGenEnabled", "alterAgentEnabled"].forEach((key) => {
      expect(applyAcademyAiFlags(academy, { [key]: false })).toEqual({ ok: true, flagsOnly: true });
      expect(academy[key]).toBe(false);
      applyAcademyAiFlags(academy, { [key]: true });
      expect(academy[key]).toBe(true);
    });
    expect(academy.aiEnabled).toBe(true);
  });

  test("아카데미 관리자는 나머지 기능도 끌 수 있지만 다시 켜지는 못한다", () => {
    ["alterSchedulesEnabled", "webSearchEnabled", "alterMcpEnabled", "alterStudentModeEnabled", "alterDmEnabled", "alterGoogleCalendarEnabled", "alterExternalMcpEnabled", "alterGoogleDriveEnabled"].forEach((key) => {
      const academy = { aiEnabled: true, [key]: true };
      expect(applyAcademyAiFlags(academy, { [key]: false }).ok).toBe(true);
      expect(academy[key]).toBe(false);
      expect(applyAcademyAiFlags(academy, { [key]: true }).status).toBe(403);
      expect(academy[key]).toBe(false);
    });
  });

  test("아카데미 관리자는 AI 전체를 바꾸거나 빈 요청·틀린 값을 보낼 수 없다", () => {
    const academy = { aiEnabled: true, imageGenEnabled: true };
    [{}, { aiEnabled: false }, { aiEnabled: false, imageGenEnabled: false }, { imageGenEnabled: "false" }].forEach((body) => expect(applyAcademyAiFlags(academy, body).status).toBe(403));
    expect(academy).toEqual({ aiEnabled: true, imageGenEnabled: true });
  });

  test("only an owner turns the MCP server on, and that body does not flip AI", () => {
    const academy = { aiEnabled: true, alterMcpEnabled: false, alterEventTriggersEnabled: false };
    expect(applyAcademyAiFlags(academy, { alterMcpEnabled: true }, { owner: false }).status).toBe(403);
    expect(
      applyAcademyAiFlags(academy, { alterEventTriggersEnabled: true, alterMcpEnabled: true }, { owner: false }).status
    ).toBe(403);
    expect(academy.alterMcpEnabled).toBe(false);
    applyAcademyAiFlags(academy, { alterMcpEnabled: true }, { owner: true });
    expect(academy).toMatchObject({ aiEnabled: true, alterMcpEnabled: true });
    applyAcademyAiFlags(academy, { alterMcpEnabled: "false" }, { owner: true });
    expect(academy.alterMcpEnabled).toBe(true);
  });

  test("only an owner turns Alter 1:1 messages on, and that body does not flip AI", () => {
    const academy = { aiEnabled: true, alterDmEnabled: false, alterEventTriggersEnabled: false };
    expect(
      applyAcademyAiFlags(academy, { alterEventTriggersEnabled: true, alterDmEnabled: true }, { owner: false }).status
    ).toBe(403);
    expect(academy.alterDmEnabled).toBe(false);
    applyAcademyAiFlags(academy, { alterDmEnabled: true }, { owner: true });
    expect(academy).toMatchObject({ aiEnabled: true, alterDmEnabled: true });
  });
});
