/** 도구가 선언한 턴 앞 미리 읽기(agent/toolPrereads.js): 실린 도구만, 실패는 건너뛴다. */
import { loadToolPrereadParts, loadToolPrereads } from "../toolPrereads.js";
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

  test("학생 정보 도구의 미리 읽기도 턴에 학생 정보를 읽었다고 표시한다(웹 검색 유출 막기)", async () => {
    const turnFacts = newTurnFacts([]);
    const tools = [
      { name: "roster", studentData: true, preread: async () => "가학생 010-0000-0000" },
      { name: "guide", preread: async () => "도움말" },
    ];
    await loadToolPrereads({ ctx: { turnFacts }, message: "말", tools });
    expect(turnFacts.studentData).toBe(true);
    const plain = newTurnFacts([]);
    await loadToolPrereads({ ctx: { turnFacts: plain }, message: "말", tools: [tools[1]] });
    expect(plain.studentData).not.toBe(true);
  });
});

it("사실과 남이 쓴 글을 함께 낸 미리 읽기는 글만 데이터 칸으로 싣고 읽었다고 표시한다", async () => {
  const ctx = { turnFacts: {} };
  const tools = [{ name: "write_document", preread: async () => ({ facts: "이 틀로 씁니다.", data: "## <b>안건</b>" }) }];
  const { facts, data } = await loadToolPrereadParts({ ctx, message: "회의록", tools });
  expect(facts).toBe("이 틀로 씁니다.");
  expect(data).toContain("‹b›안건");
  expect(ctx.turnFacts.untrustedSources).toEqual(["write_document"]);
});

it("코드가 정한 안내만 낸 미리 읽기는, 결과가 남의 글인 도구라도 남의 글을 읽었다고 표시하지 않는다", async () => {
  const ctx = { turnFacts: newTurnFacts([]) };
  const tools = [{ name: "web_search", untrustedOutput: true, preread: async () => ({ facts: "갈래마다 찾습니다." }) }];
  expect(await loadToolPrereadParts({ ctx, message: "자료 조사", tools })).toEqual({ facts: "갈래마다 찾습니다.", data: "" });
  expect(ctx.turnFacts.untrustedSources || []).toEqual([]);
});
