import { RUNTIME_FIELDS, SERVER_ONLY_FIELDS, createAgentTools, listTools, toRuntimeTool } from "../registry.js";

const TOOLS = listTools();

describe("toRuntimeTool 칸 계약(#1489 41R)", () => {
  test("정의의 칸은 모두 실행 고리 칸이거나 서버 전용 칸이다", () => {
    const known = new Set([...RUNTIME_FIELDS, ...SERVER_ONLY_FIELDS]);
    const unknown = new Set();
    for (const tool of TOOLS) for (const key of Object.keys(tool)) if (!known.has(key)) unknown.add(key);
    expect([...unknown]).toEqual([]);
  });

  test("stores·activity·notFor가 실행 도구에 남는다", () => {
    const todos = createAgentTools().find((tool) => tool.name === "get_my_todos");
    expect(todos.stores).toEqual(expect.arrayContaining(["리마인더"]));
    const tool = TOOLS.find((one) => one.activity);
    if (tool) expect(toRuntimeTool(tool, {}).activity).toBe(tool.activity);
  });
});
