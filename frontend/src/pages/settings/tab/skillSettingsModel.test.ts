import {
  creatableVisibilities,
  emptySkillForm,
  skillFormError,
  skillVisibilityLabel,
  sortSkills,
  toggleSkillTool,
} from "./skillSettingsModel";

const form = (extra = {}) => ({
  ...emptySkillForm(),
  name: "주간 정리",
  prompt: "할 일을 본다.",
  tools: ["get_my_todos"],
  ...extra,
});

describe("skillSettingsModel", () => {
  it("checks the same rules as the server before saving", () => {
    expect(skillFormError(form())).toBe("");
    expect(skillFormError(form({ name: " " }))).toContain("이름");
    expect(skillFormError(form({ prompt: "" }))).toContain("절차");
    expect(skillFormError(form({ tools: [] }))).toContain("하나 이상");
    expect(skillFormError(form({ name: "가".repeat(41) }))).toContain("40자");
    expect(skillFormError(form({ tools: ["a", "b", "c", "d", "e", "f", "g"] }))).toContain("6개");
  });

  it("does not add a tool past the limit and removes a checked one", () => {
    expect(toggleSkillTool(["a"], "b", 2)).toEqual(["a", "b"]);
    expect(toggleSkillTool(["a", "b"], "c", 2)).toEqual(["a", "b"]);
    expect(toggleSkillTool(["a", "b"], "a", 2)).toEqual(["b"]);
  });

  it("offers the school-official scope only to school managers", () => {
    expect(creatableVisibilities(false)).toEqual(["personal", "shared"]);
    expect(creatableVisibilities(true)).toContain("school");
    expect(skillVisibilityLabel("shared")).toBe("학교 교사와 공유");
  });

  it("lists my skills first, then school-official, then shared", () => {
    const row = (name: string, visibility: "personal" | "shared" | "school", mine: boolean) => ({
      _id: name,
      name,
      when: "",
      prompt: "",
      tools: [],
      visibility,
      ownerName: "",
      mine,
      canEdit: mine,
      canPromote: false,
    });
    const sorted = sortSkills([row("공유", "shared", false), row("공식", "school", false), row("내것", "personal", true)]);
    expect(sorted.map((skill) => skill.name)).toEqual(["내것", "공식", "공유"]);
  });
});
