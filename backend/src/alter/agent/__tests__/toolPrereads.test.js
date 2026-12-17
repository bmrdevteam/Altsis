/** 도구가 선언한 턴 앞 미리 읽기(agent/toolPrereads.js): 실린 도구만, 실패는 건너뛴다. */
import { loadToolPrereads } from "../toolPrereads.js";
import { newTurnFacts } from "../turnTools.js";
import { toRuntimeTool } from "../../tools/registry.js";
import createCourse from "../../tools/defs/createCourse.tool.js";

describe("loadToolPrereads", () => {
  test("preread가 있는 도구의 글만 모으고, 실패하거나 빈 글은 뺀다", async () => {
    const tools = [
      { name: "a", preread: async (_ctx, message) => `a:${message}` },
      { name: "b" },
      { name: "c", preread: async () => { throw new Error("db"); } },
      { name: "d", preread: async () => "  " },
    ];
    expect(await loadToolPrereads({ ctx: {}, message: "말", tools })).toBe("a:말");
    expect(await loadToolPrereads({ ctx: {}, message: "말", tools: [] })).toBe("");
    // 사실을 낸 도구만 찾아본 도구로 센다(rem-missing: 미리 읽은 대조로 없다고 답한 턴을 다시 읽게 하지 않음).
    const turnFacts = newTurnFacts([]);
    await loadToolPrereads({ ctx: { turnFacts }, message: "말", tools });
    expect([...turnFacts.prereadTools]).toEqual(["a"]);
  });

  test("실행 도구도 같은 deps로 preread를 넘긴다", async () => {
    const deps = { loadCreateCourse: async () => ({ season: { formSyllabus: { data: [{ type: "table", data: { table: [[{ type: "input", id: "g", name: "목표", required: true }]] } }] } } }) };
    const runtime = toRuntimeTool(createCourse, deps);
    expect(await loadToolPrereads({ ctx: {}, message: "새 수업 개설해 줘", tools: [runtime] })).toContain("「목표」");
  });
});
