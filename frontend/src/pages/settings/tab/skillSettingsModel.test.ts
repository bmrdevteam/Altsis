import {
  creatableVisibilities,
  emptySkillForm,
  parseSkillImport,
  skillExportData,
  skillExportFilename,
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

  it("exports only the procedure and tools, and imports them back", () => {
    const skill = {
      _id: "a".repeat(24),
      ...form({ when: "금요일" }),
      visibility: "shared" as const,
      mine: false,
      canEdit: false,
      canPromote: false,
      ownerName: "김교사",
    };
    const data = skillExportData(skill);
    expect(Object.keys(data).sort()).toEqual(["format", "name", "prompt", "tools", "version", "when"]);
    expect(JSON.stringify(data)).not.toContain("김교사");
    const back = parseSkillImport(JSON.stringify(data), ["get_my_todos"]);
    expect(back).toEqual({ ok: true, form: form({ when: "금요일" }), droppedTools: [] });
    expect(skillExportFilename("주간 / 정리")).toBe("alter-skill-주간_정리.json");
  });

  it("drops unknown or excess tools and refuses other files", () => {
    const file = (extra = {}) =>
      JSON.stringify({ format: "altsis.alter-skill", version: 1, name: "a", prompt: "b", ...extra });
    const result = parseSkillImport(
      file({ tools: ["get_my_todos", "save_record", "get_my_todos", 3, "get_school_calendar"] }),
      ["get_my_todos", "get_school_calendar"],
      { perUser: 20, name: 40, when: 200, prompt: 2000, tools: 1 }
    );
    expect(result).toEqual({
      ok: true,
      form: { name: "a", when: "", prompt: "b", tools: ["get_my_todos"] },
      droppedTools: ["save_record", "get_school_calendar"],
    });
    expect(parseSkillImport("not json", []).ok).toBe(false);
    expect(parseSkillImport(JSON.stringify({ name: "a", prompt: "b" }), []).ok).toBe(false);
    expect(parseSkillImport(file({ version: 2 }), []).ok).toBe(false);
    expect(parseSkillImport(file({ prompt: " " }), []).ok).toBe(false);
    expect(parseSkillImport(file({ name: { $ne: 1 } }), []).ok).toBe(false);
    expect(parseSkillImport("x".repeat(20001), []).ok).toBe(false);
  });
});
