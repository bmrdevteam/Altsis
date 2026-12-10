import {
  canUseSchoolWorkChips,
  nextSkillOnChipClick,
  unifySkill,
  visibleSkillChips,
} from "./visibleSkillChips";

// 2026-12-10: 챗봇·검색·수업 점검·학생 지원·행정 정리는 에이전트 하나로 합쳤다.
// 화면별 초안 칩(평가·기록 초안 등)은 그 화면에서 바로 반영하므로 남긴다.
describe("visibleSkillChips", () => {
  test("the only conversation mode is the agent", () => {
    expect(visibleSkillChips({ auth: "admin", suggested: ["chat"] })).toEqual(["agent"]);
    expect(
      visibleSkillChips({ auth: "member", registrationRole: "teacher" })
    ).toEqual(["agent"]);
  });

  test("an admin on a page suggesting form-draft sees it after the agent", () => {
    const chips = visibleSkillChips({ auth: "admin", suggested: ["form-draft"] });
    expect(chips).toEqual(["agent", "form-draft"]);
  });

  test("a teacher never sees form-draft even if the page suggests it", () => {
    const chips = visibleSkillChips({
      auth: "member",
      registrationRole: "teacher",
      suggested: ["form-draft", "syllabus-draft", "chat"],
    });
    expect(chips).toEqual(["agent", "syllabus-draft"]);
  });

  test("a student only sees the agent chip (student mode)", () => {
    const chips = visibleSkillChips({
      auth: "member",
      registrationRole: "student",
      suggested: ["form-draft", "chat"],
      selected: "syllabus-draft",
    });
    expect(chips).toEqual(["agent"]);
  });

  test("a draft chip already selected stays visible; a merged mode shows as the agent", () => {
    expect(
      visibleSkillChips({ auth: "admin", suggested: ["chat"], selected: "document-draft" })
    ).toEqual(["agent", "document-draft"]);
    expect(
      visibleSkillChips({ auth: "member", registrationRole: "teacher", selected: "class-review" })
    ).toEqual(["agent"]);
  });

  test("pressing the selected draft chip goes back to the agent", () => {
    expect(nextSkillOnChipClick("form-draft", "form-draft")).toBe("agent");
    expect(nextSkillOnChipClick("form-draft", "agent")).toBe("agent");
    expect(nextSkillOnChipClick("agent", "chat")).toBe("agent");
  });

  test("merged modes unify to the agent", () => {
    for (const id of ["chat", "search", "class-review", "student-support", "admin-brief"] as const) {
      expect(unifySkill(id)).toBe("agent");
    }
    expect(unifySkill("evaluation-draft")).toBe("evaluation-draft");
  });

  it("allows school-work skills only for a teacher registration", () => {
    expect(canUseSchoolWorkChips("member", "teacher")).toBe(true);
    expect(canUseSchoolWorkChips("member", "student")).toBe(false);
    expect(canUseSchoolWorkChips("admin", "")).toBe(false);
    expect(canUseSchoolWorkChips("student", "teacher")).toBe(false);
  });
});
