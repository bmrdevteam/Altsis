import { applyAcademyAiFlags } from "../../src/services/academyAiFlags.js";

describe("academy AI flags", () => {
  test("a feature switch changes only itself, and that body does not flip AI", () => {
    const owner = { aiEnabled: true, alterEventTriggersEnabled: false, webSearchEnabled: false };
    applyAcademyAiFlags(owner, { webSearchEnabled: true }, { owner: true });
    expect(owner.webSearchEnabled).toBe(true);
    expect(owner.aiEnabled).toBe(true);

    const toggle = { aiEnabled: true, webSearchEnabled: false };
    applyAcademyAiFlags(toggle, {}, { owner: true });
    expect(toggle.aiEnabled).toBe(false);

    const admin = { aiEnabled: true, alterEventTriggersEnabled: false, webSearchEnabled: false };
    expect(applyAcademyAiFlags(admin, { webSearchEnabled: true }, { owner: false })).toEqual({ ok: true, flagsOnly: true });
    expect(admin).toEqual({ aiEnabled: true, alterEventTriggersEnabled: false, webSearchEnabled: true });

    const events = { aiEnabled: true, alterEventTriggersEnabled: false, webSearchEnabled: false };
    const applied = applyAcademyAiFlags(events, { alterEventTriggersEnabled: true }, { owner: false });
    expect(applied.flagsOnly).toBe(true);
    expect(events.alterEventTriggersEnabled).toBe(true);
    expect(events.webSearchEnabled).toBe(false);

    const ownerImage = { aiEnabled: true, imageGenEnabled: false };
    applyAcademyAiFlags(ownerImage, { imageGenEnabled: true }, { owner: true });
    expect(ownerImage.imageGenEnabled).toBe(true);
    expect(ownerImage.aiEnabled).toBe(true);

    const malformed = { aiEnabled: true, webSearchEnabled: false, imageGenEnabled: false };
    applyAcademyAiFlags(malformed, { webSearchEnabled: "true", imageGenEnabled: 1 }, { owner: true });
    expect(malformed.webSearchEnabled).toBe(false);
    expect(malformed.imageGenEnabled).toBe(false);
    expect(malformed.aiEnabled).toBe(true);

    const pair = { aiEnabled: false, webSearchEnabled: false, imageGenEnabled: false };
    applyAcademyAiFlags(pair, { webSearchEnabled: true, imageGenEnabled: false }, { owner: true });
    expect(pair).toMatchObject({ aiEnabled: false, webSearchEnabled: true, imageGenEnabled: false });
  });

  test.each([
    "alterAgentEnabled", "imageGenEnabled", "alterEventTriggersEnabled", "alterSchedulesEnabled", "webSearchEnabled",
    "alterMcpEnabled", "alterStudentModeEnabled", "alterDmEnabled", "alterDmReadEnabled", "alterGoogleCalendarEnabled", "alterGoogleDriveEnabled",
  ])("아카데미 관리자는 %s를 켜고 끈다", (key) => {
    const academy = { aiEnabled: true };
    [true, false, true].forEach((value) => {
      expect(applyAcademyAiFlags(academy, { [key]: value })).toEqual({ ok: true, flagsOnly: true });
      expect(academy).toEqual({ aiEnabled: true, [key]: value });
    });
  });

  test("외부 MCP 서버는 서버를 등록하는 소유자만 켜고 끈다", () => {
    const academy = { aiEnabled: true, alterExternalMcpEnabled: true, webSearchEnabled: false };
    [{ alterExternalMcpEnabled: false }, { webSearchEnabled: true, alterExternalMcpEnabled: true }].forEach((body) => expect(applyAcademyAiFlags(academy, body).status).toBe(403));
    expect(academy).toEqual({ aiEnabled: true, alterExternalMcpEnabled: true, webSearchEnabled: false });
    expect(applyAcademyAiFlags(academy, { alterExternalMcpEnabled: false }, { owner: true }).ok).toBe(true);
  });

  test("아카데미 관리자는 AI 전체를 바꾸거나 빈 요청·틀린 값을 보낼 수 없다", () => {
    const academy = { aiEnabled: true, imageGenEnabled: true };
    [{}, { aiEnabled: false }, { aiEnabled: false, imageGenEnabled: false }, { imageGenEnabled: "false" }].forEach((body) => expect(applyAcademyAiFlags(academy, body).status).toBe(403));
    expect(academy).toEqual({ aiEnabled: true, imageGenEnabled: true });
  });
});
