import {
  canUseSchoolWorkChips,
  nextSkillOnChipClick,
  visibleSkillChips,
} from "./visibleSkillChips";

describe("visibleSkillChips", () => {
  test("an admin on a page suggesting only chat does not see form-draft", () => {
    const chips = visibleSkillChips({
      auth: "admin",
      suggested: ["chat"],
    });
    expect(chips).not.toContain("form-draft");
    expect(chips).toEqual(["agent", "search", "chat"]);
  });

  test("an admin on a page suggesting form-draft sees it", () => {
    const chips = visibleSkillChips({
      auth: "admin",
      suggested: ["form-draft"],
    });
    expect(chips).toContain("form-draft");
    expect(chips.slice(0, 3)).toEqual(["agent", "search", "chat"]);
  });

  test("a teacher never sees form-draft even if the page suggests it", () => {
    const chips = visibleSkillChips({
      auth: "member",
      registrationRole: "teacher",
      suggested: ["form-draft", "syllabus-draft", "chat"],
    });
    expect(chips).not.toContain("form-draft");
    expect(chips).toContain("syllabus-draft");
    expect(chips.slice(0, 3)).toEqual(["agent", "search", "chat"]);
  });

  test("a student only sees the three mode chips", () => {
    const chips = visibleSkillChips({
      auth: "member",
      registrationRole: "student",
      suggested: ["form-draft", "chat"],
      selected: "syllabus-draft",
    });
    expect(chips).toEqual(["agent", "search", "chat"]);
  });

  test("a chip already selected in the conversation stays visible", () => {
    const chips = visibleSkillChips({
      auth: "admin",
      suggested: ["chat"],
      selected: "document-draft",
    });
    expect(chips).toContain("document-draft");
    expect(chips).not.toContain("form-draft");
    expect(chips.slice(0, 3)).toEqual(["agent", "search", "chat"]);
  });

  test("pressing the selected form chip clears it", () => {
    expect(nextSkillOnChipClick("form-draft", "form-draft")).toBe("chat");
    expect(nextSkillOnChipClick("form-draft", "agent")).toBe("agent");
    expect(nextSkillOnChipClick("chat", "chat")).toBe("chat");
  });

  test("a teacher sees the school-work chips on any page; students and admins without a teacher registration do not", () => {
    const teacher = visibleSkillChips({
      auth: "member",
      registrationRole: "teacher",
    });
    expect(teacher).toEqual([
      "agent",
      "search",
      "chat",
      "class-review",
      "student-support",
      "admin-brief",
    ]);
    const student = visibleSkillChips({
      auth: "member",
      registrationRole: "student",
      selected: "class-review",
    });
    expect(student).toEqual(["agent", "search", "chat"]);
    expect(visibleSkillChips({ auth: "admin" })).not.toContain("class-review");
  });

  test("pressing the selected school-work chip clears it", () => {
    expect(nextSkillOnChipClick("class-review", "class-review")).toBe("chat");
    expect(nextSkillOnChipClick("chat", "student-support")).toBe(
      "student-support"
    );
  });

  it("allows school-work chips only for a teacher registration", () => {
    expect(canUseSchoolWorkChips("member", "teacher")).toBe(true);
    expect(canUseSchoolWorkChips("member", "student")).toBe(false);
    expect(canUseSchoolWorkChips("admin", "")).toBe(false);
    expect(canUseSchoolWorkChips("student", "teacher")).toBe(false);
  });
});
