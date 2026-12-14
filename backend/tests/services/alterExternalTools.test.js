/**
 * 외부 MCP 도구의 허용 인자(#880 Q1): 기본 차단, 학생 이름·연락처·평가 같은 인자는 허용하지 못함,
 * 다시 받을 때 바뀐 도구는 허용 인자를 잃음, 허용하지 않은 인자는 보내지 않음.
 */
import {
  EXTERNAL_WRITE,
  applyToolChoices,
  catalogParams,
  publicTool,
  sensitiveField,
  toolsFromList,
  unsentFields,
} from "../../src/services/alterExternalTools.js";

const LIST = {
  tools: [
    {
      name: "search_docs",
      description: "문서 찾기",
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: "object",
        properties: { query: {}, limit: {}, studentName: {}, phone: {}, "이상한\n키": {} },
        required: ["query"],
      },
    },
    { name: "send_mail", description: "메일 보내기", inputSchema: { type: "object", properties: { to: {}, body: {} } } },
  ],
};

describe("외부 도구 허용 인자", () => {
  it("학생 이름·연락처·생일·성적·평가처럼 보이는 인자를 알아본다", () => {
    for (const key of ["studentName", "student_id", "name", "full_name", "userName", "phone", "parentEmail", "birthDate", "scores", "evaluation", "records"]) {
      expect([key, sensitiveField(key)]).toEqual([key, true]);
    }
    for (const key of ["query", "limit", "fileName", "city", "date", "keyword", "page"]) {
      expect([key, sensitiveField(key)]).toEqual([key, false]);
    }
  });

  it("처음 받은 도구는 꺼진 채로, 보낼 인자 없이 온다(기본 차단)", () => {
    const tools = toolsFromList(LIST);
    expect(tools.map((t) => [t.name, t.allowed, t.allowedFields])).toEqual([
      ["search_docs", false, []],
      ["send_mail", false, []],
    ]);
    expect(publicTool(tools[0]).fields).toEqual([
      { key: "query", required: true, sensitive: false, allowed: false },
      { key: "limit", required: false, sensitive: false, allowed: false },
      { key: "studentName", required: false, sensitive: true, allowed: false },
      { key: "phone", required: false, sensitive: true, allowed: false },
    ]);
  });

  it("소유자가 고른 인자만 허용하고, 민감한 인자·없는 인자·읽기 전용이 아닌 도구는 거절한다", () => {
    const tools = toolsFromList(LIST);
    const next = applyToolChoices(tools, { allowedTools: ["search_docs"], allowedFields: { search_docs: ["query"] } });
    expect(next[0]).toMatchObject({ allowed: true, allowedFields: ["query"] });
    expect(catalogParams(next[0])).toEqual(["query"]);
    expect(() => applyToolChoices(tools, { allowedFields: { search_docs: ["studentName"] } })).toThrow(/학교 밖으로 보낼 수 없습니다/);
    expect(() => applyToolChoices(tools, { allowedFields: { search_docs: ["nope"] } })).toThrow(/없는 인자/);
    expect(() => applyToolChoices(tools, { allowedFields: { ghost: ["query"] } })).toThrow(/없는 도구/);
    expect(() => applyToolChoices(tools, { allowedTools: ["send_mail"] })).toThrow(/읽기 전용/);
    // 원래 목록은 바꾸지 않는다.
    expect(tools[0].allowedFields).toEqual([]);
  });

  it("허용하지 않은 인자가 있으면 보내지 않고 허용 인자를 알려 준다", () => {
    const [tool] = applyToolChoices(toolsFromList(LIST), { allowedTools: ["search_docs"], allowedFields: { search_docs: ["query", "limit"] } });
    expect(unsentFields(tool, { query: "급식", limit: 3 })).toBeNull();
    const err = unsentFields(tool, { query: "급식", phone: "010" });
    expect(err.code).toBe("MCP_FIELD_NOT_ALLOWED");
    expect(err.message).toContain("query, limit");
    expect(err.message).toContain("phone");
    expect(unsentFields({ ...tool, allowedFields: [] }, {})).toBeNull();
    expect(unsentFields({ ...tool, allowedFields: [] }, { query: "x" }).message).toContain("인자 없이만");
  });

  it("다시 받아 그대로인 도구는 허용 인자를 지키고, 바뀐 도구는 잃는다", () => {
    const allowed = applyToolChoices(toolsFromList(LIST), { allowedTools: ["search_docs"], allowedFields: { search_docs: ["query"] } });
    expect(toolsFromList(LIST, allowed)[0]).toMatchObject({ allowed: true, allowedFields: ["query"] });
    const changed = { tools: [{ ...LIST.tools[0], description: "이제 지웁니다" }] };
    expect(toolsFromList(changed, allowed)[0]).toMatchObject({ allowed: false, allowedFields: [] });
  });

  it("외부 쓰기는 아직 열지 않고, 열 때 카드에 받는 곳과 내용 전체를 보여 줄 자리만 둔다", () => {
    expect(EXTERNAL_WRITE).toEqual({ enabled: false, academyFlag: "alterExternalWriteEnabled", card: ["recipient", "fullContent"] });
  });
});
