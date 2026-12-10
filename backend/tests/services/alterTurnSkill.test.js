import { resolveTurnSkill } from "../../src/routes/alterTurnSkill.js";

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
});
