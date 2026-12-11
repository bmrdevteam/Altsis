import { isKnownTurnSkill, resolveTurnSkill } from "../../src/routes/alterTurnSkill.js";

const ID = "64b000000000000000000001";

describe("resolveTurnSkill", () => {
  test("a custom skill turn runs and is stored as agent, whatever skill came with it", () => {
    for (const rawSkill of ["chat", "syllabus-draft", "class-review", undefined]) {
      expect(resolveTurnSkill({ rawSkill, rawCustomSkillId: ID })).toEqual({
        skill: "agent",
        chipSkill: "",
        customSkillId: ID,
        runAs: "agent",
      });
    }
  });

  test("a custom skill id that is not a 24-hex string is ignored", () => {
    for (const bad of [{ $ne: null }, ["x"], "nope", 5, ""]) {
      const got = resolveTurnSkill({ rawSkill: "chat", rawCustomSkillId: bad });
      expect(got).toMatchObject({ skill: "chat", customSkillId: "", runAs: "chat" });
    }
  });

  test("a school-work chip runs as agent but keeps its own name", () => {
    expect(resolveTurnSkill({ rawSkill: "class-review" })).toEqual({
      skill: "class-review",
      chipSkill: "class-review",
      customSkillId: "",
      runAs: "agent",
    });
  });

  test("without a skill it falls back to chat when detection is off", () => {
    expect(resolveTurnSkill({ autoDetectSkill: false, message: "평가 초안 작성해 줘" }).skill).toBe("chat");
  });

  test("chat with autoDetectSkill sent as true routes data and work questions (X01·X02)", () => {
    expect(
      resolveTurnSkill({ rawSkill: "chat", message: "12학년 학생 몇 명이야?", explicitDetect: true }).skill
    ).toBe("search");
    expect(resolveTurnSkill({ rawSkill: "chat", message: "오늘 할 일 알려줘", explicitDetect: true }).runAs).toBe(
      "agent"
    );
  });

  test("chat without an explicit autoDetectSkill stays chat", () => {
    expect(resolveTurnSkill({ rawSkill: "chat", message: "12학년 학생 몇 명이야?" }).skill).toBe("chat");
  });
});

describe("isKnownTurnSkill", () => {
  test("knows catalog modes, the legacy name and school-work chips", () => {
    for (const id of ["chat", "agent", "search", "syllabus-draft", "syllabus-review", "class-review"]) {
      expect(isKnownTurnSkill(id)).toBe(true);
    }
  });

  test("rejects anything else", () => {
    for (const id of ["", "no-such-skill", "CHAT ", "__proto__", "constructor"]) {
      expect(isKnownTurnSkill(id)).toBe(false);
    }
  });
});
