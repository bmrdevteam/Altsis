import {
  canUseSchoolWorkChips,
  nextSkillOnChipClick,
  unifySkill,
  visibleSkillChips,
} from "./visibleSkillChips";

// 2026-12-10: 검색·수업 점검·학생 지원·행정 정리는 에이전트 하나로 합쳤다.
// 2026-12-21(계획 3단계): 챗봇을 되살려 대화 모드는 챗봇(기본)과 에이전트 둘이다.
// 화면별 초안 칩(평가·기록 초안 등)은 그 화면에서 바로 반영하므로 남긴다.
describe("visibleSkillChips", () => {
  test("conversation modes are the chatbot and the agent", () => {
    expect(visibleSkillChips({ auth: "admin", suggested: ["chat"] })).toEqual(["chat", "agent"]);
    expect(
      visibleSkillChips({ auth: "member", registrationRole: "teacher" })
    ).toEqual(["chat", "agent"]);
  });

  test("an admin on a page suggesting form-draft sees it after the agent", () => {
    const chips = visibleSkillChips({ auth: "admin", suggested: ["form-draft"] });
    expect(chips).toEqual(["chat", "agent", "form-draft"]);
  });

  test("form-draft follows the school manager role, not the account grade", () => {
    const at = { registrationRole: "teacher", suggested: ["form-draft" as const] };
    expect(visibleSkillChips({ ...at, auth: "member", schoolManager: true })).toContain("form-draft");
    expect(visibleSkillChips({ ...at, auth: "manager", schoolManager: false })).not.toContain("form-draft");
  });

  test("a teacher never sees form-draft even if the page suggests it", () => {
    const chips = visibleSkillChips({
      auth: "member",
      registrationRole: "teacher",
      suggested: ["form-draft", "syllabus-draft", "chat"],
    });
    expect(chips).toEqual(["chat", "agent", "syllabus-draft"]);
  });

  test("이미지는 학원이 켰을 때 교사에게 어느 화면에서나 보이고, 발표 화면에서는 발표 옆이다", () => {
    const teacher = { auth: "member", registrationRole: "teacher" };
    expect(visibleSkillChips({ ...teacher, suggested: ["document-draft"], images: true })).toEqual(["chat", "agent", "document-draft", "image-draft"]);
    expect(visibleSkillChips({ ...teacher, suggested: ["deck-draft", "image-draft", "chat"], images: true })).toEqual(["chat", "agent", "deck-draft", "image-draft"]);
    expect(visibleSkillChips({ ...teacher, suggested: ["deck-draft", "image-draft", "chat"] })).toEqual(["chat", "agent", "deck-draft"]);
    expect(visibleSkillChips({ auth: "member", registrationRole: "student", images: true })).toEqual(["agent"]);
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
    ).toEqual(["chat", "agent", "document-draft"]);
    expect(
      visibleSkillChips({ auth: "member", registrationRole: "teacher", selected: "class-review" })
    ).toEqual(["chat", "agent"]);
  });

  test("pressing the selected draft chip goes back to the chatbot", () => {
    expect(nextSkillOnChipClick("form-draft", "form-draft")).toBe("chat");
    expect(nextSkillOnChipClick("form-draft", "agent")).toBe("agent");
    expect(nextSkillOnChipClick("agent", "chat")).toBe("chat");
  });

  test("merged modes unify to the agent, the chatbot stays", () => {
    for (const id of ["search", "class-review", "student-support", "admin-brief"] as const) {
      expect(unifySkill(id)).toBe("agent");
    }
    expect(unifySkill("chat")).toBe("chat");
    expect(unifySkill("evaluation-draft")).toBe("evaluation-draft");
  });

  it("allows school-work skills only for a teacher registration", () => {
    expect(canUseSchoolWorkChips("member", "teacher")).toBe(true);
    expect(canUseSchoolWorkChips("member", "student")).toBe(false);
    expect(canUseSchoolWorkChips("admin", "")).toBe(false);
    expect(canUseSchoolWorkChips("student", "teacher")).toBe(false);
  });
});
