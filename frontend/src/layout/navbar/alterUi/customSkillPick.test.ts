import { customSkillLabel, customSkillRequestFields, keepPickedSkill } from "./customSkillPick";

describe("customSkillPick", () => {
  it("sends the custom skill id only on an agent turn", () => {
    expect(customSkillRequestFields("agent", "abc")).toEqual({ customSkillId: "abc" });
    expect(customSkillRequestFields("chat", "abc")).toEqual({});
    expect(customSkillRequestFields("class-review", "abc")).toEqual({});
    expect(customSkillRequestFields("agent", "")).toEqual({});
  });

  it("drops a picked skill that is no longer listed", () => {
    expect(keepPickedSkill("a", [{ _id: "a" }])).toBe("a");
    expect(keepPickedSkill("a", [{ _id: "b" }])).toBe("");
    expect(keepPickedSkill("", [{ _id: "b" }])).toBe("");
  });

  it("keeps a bubble label only when it has a name", () => {
    expect(customSkillLabel({ id: "a", name: " 주간 정리 " })).toEqual({ id: "a", name: "주간 정리" });
    expect(customSkillLabel(null)).toBeNull();
    expect(customSkillLabel({ id: "a", name: "" })).toBeNull();
    expect(customSkillLabel({ id: "a", name: { x: 1 } })).toBeNull();
  });
});
