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

  test("응답 초안 칩은 화면에 넣을 재료가 없으면 에이전트가 사용자 말에서 내용을 옮기게 한다(재료 계약)", () => {
    const fields = [{ fieldId: "doc", label: "기안문", type: "docResponse", template: "| 품명 | (작성) |" }];
    const empty = { pageType: "form-response", fields, currentResponses: { doc: "| 품명 | (작성) |" } };
    expect(resolveTurnSkill({ rawSkill: "form-response-draft", context: empty })).toMatchObject({ skill: "form-response-draft", runAs: "agent" });
    // 첨부가 있거나 이미 쓴 칸이 있으면 실행기를 바로 부른다.
    const withFile = { ...empty, attachments: [{ kind: "image", key: "alt/alter/r.png" }] };
    expect(resolveTurnSkill({ rawSkill: "form-response-draft", context: withFile }).runAs).toBe("form-response-draft");
    const written = { ...empty, currentResponses: { doc: "| 품명 | 복사 용지 |" } };
    expect(resolveTurnSkill({ rawSkill: "form-response-draft", context: written }).runAs).toBe("form-response-draft");
    // 바로 앞 답이 채울 칸 되묻기면 이번 말이 그 답이라 바로 만든다.
    const history = [{ role: "assistant", content: "칸에 넣을 내용을 알려 주시면 바로 초안을 만들게요." }];
    expect(resolveTurnSkill({ rawSkill: "form-response-draft", context: empty, history }).runAs).toBe("form-response-draft");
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
