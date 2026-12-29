import {
  creatableVisibilities,
  emptySkillForm,
  parseSkillImport,
  skillExportData,
  skillExportFilename,
  skillFormError,
  skillLineDiff,
  skillVersionChanges,
  skillVersionTitle,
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
    expect(back).toEqual({ ok: true, form: form({ when: "금요일" }), droppedTools: 0, tooLong: false });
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
      droppedTools: 3,
      tooLong: false,
    });
    const hidden = parseSkillImport(
      file({ name: " 주\u200B간\u202E ", prompt: "1. 본다\r\n\r\n\r\n2.  정리\u200D", tools: ["get_my_todos"] }),
      ["get_my_todos"]
    );
    expect(hidden.ok && hidden.form).toEqual({ name: "주간", when: "", prompt: "1. 본다\n\n2. 정리", tools: ["get_my_todos"] });
    expect(parseSkillImport(file({ name: "가".repeat(41), tools: [] }), ["get_my_todos"])).toMatchObject({ tooLong: true });
    expect(parseSkillImport(file(), []).ok).toBe(false);
    expect(parseSkillImport("not json", ["get_my_todos"]).ok).toBe(false);
    expect(parseSkillImport(JSON.stringify({ name: "a", prompt: "b" }), ["get_my_todos"]).ok).toBe(false);
    expect(parseSkillImport(file({ version: 2 }), ["get_my_todos"]).ok).toBe(false);
    expect(parseSkillImport(file({ prompt: " " }), ["get_my_todos"]).ok).toBe(false);
    expect(parseSkillImport(file({ name: { $ne: 1 } }), ["get_my_todos"]).ok).toBe(false);
    expect(parseSkillImport("x".repeat(64 * 1024 + 1), ["get_my_todos"]).ok).toBe(false);
  });
});

describe("판 기록 (이음오피스 9)", () => {
  it("절차문을 줄 단위로 견준다", () => {
    expect(skillLineDiff("1. 본다\n2. 정리\n3. 끝", "1. 본다\n2. 새로 정리\n3. 끝\n4. 보낸다")).toEqual([
      { kind: "same", text: "1. 본다" },
      { kind: "old", text: "2. 정리" },
      { kind: "now", text: "2. 새로 정리" },
      { kind: "same", text: "3. 끝" },
      { kind: "now", text: "4. 보낸다" },
    ]);
    expect(skillLineDiff("", "한 줄")).toEqual([{ kind: "now", text: "한 줄" }]);
    expect(skillLineDiff("같음", "같음")).toEqual([{ kind: "same", text: "같음" }]);
  });

  it("판과 지금의 차이를 한 줄씩 적는다", () => {
    const now = form({ when: "금요일", tools: ["get_my_todos", "get_calendar"] });
    expect(skillVersionChanges(now, now)).toEqual([]);
    const old = form({ name: "옛 이름", when: "", prompt: "할 일을 본다.\n정리한다.", tools: ["get_my_todos", "get_notices"] });
    expect(skillVersionChanges(old, now, (name) => `«${name}»`)).toEqual([
      "이름: 옛 이름 → 지금 주간 정리",
      "쓰는 때: (없음) → 지금 금요일",
      "이 판에만 있는 도구: «get_notices»",
      "지금만 있는 도구: «get_calendar»",
      "절차: 이 판에만 1줄, 지금만 0줄",
    ]);
  });

  it("판 제목은 날짜·시각과 저장한 사람", () => {
    const base = { ...form(), _id: "v1", savedByName: "가교사" };
    const at = new Date(2026, 11, 3, 9, 5).toISOString();
    expect(skillVersionTitle({ ...base, savedAt: at }, new Date(2026, 11, 13))).toBe("12월 3일 9:05 · 가교사 저장");
    expect(skillVersionTitle({ ...base, savedAt: at }, new Date(2027, 0, 2))).toBe("2026년 12월 3일 9:05 · 가교사 저장");
    expect(skillVersionTitle({ ...base, savedAt: null, savedByName: "" })).toBe("이전 판");
  });
});
