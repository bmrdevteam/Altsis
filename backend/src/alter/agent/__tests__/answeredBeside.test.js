import { runAgentLoop } from "../../../services/alterAgentProtocol.js";

const GIVEN = "이 규정을 쉬운 말로 고쳐 줘.\n제1조(목적) 이 규정은 학생 자치회의 조직과 운영에 필요한 사항을 정한다.\n제2조(구성) 회장 1명, 부회장 2명, 학급 대표로 구성한다.\n제3조(회의) 정기회는 매월 첫째 주 수요일에 연다.";
const WRITTEN = "제1조 이 규정은 학생 자치회가 하는 일을 정합니다. ".repeat(16);

const loop = async ({ message = GIVEN, text = WRITTEN, call = { name: "get_my_todos", arguments: {} }, readOnly = true, mustRead = [] }) => {
  let ran = 0;
  const tool = (name) => ({ name, label: name, readOnly, parameters: { type: "object" }, description: "", execute: async () => { ran += 1; return { summary: "없음" }; } });
  const turns = [{ text, toolCalls: [{ id: "c1", ...call }] }];
  const generate = async () => turns.shift() || { text: "조회한 뒤의 답입니다.", toolCalls: [] };
  const result = await runAgentLoop({ tools: [tool("get_my_todos"), tool("web_search")], serverCtx: {}, userMessage: message, generate, mustRead });
  return { ran, text: result.text };
};

describe("준 자료로 답을 다 쓰고 곁들여 부른 조회", () => {
  test("상관없는 조회는 돌리지 않고 다 쓴 글을 답으로 낸다", async () => {
    const out = await loop({});
    expect(out.ran).toBe(0);
    expect(out.text).toContain("학생 자치회가 하는 일");
  });
  test("찾을 말을 적은 조회, 쓰기 도구, 먼저 볼 도구가 남은 턴은 그대로 돌린다", async () => {
    expect((await loop({ call: { name: "web_search", arguments: { query: "학생 자치회 규정" } } })).ran).toBe(1);
    expect((await loop({ readOnly: false })).ran).toBe(1);
    expect((await loop({ mustRead: [{ tool: "get_my_todos", why: "먼저 봐야 합니다" }] })).ran).toBe(1);
  });
  test("자료를 주지 않은 말이거나 글이 짧으면 그대로 돌린다", async () => {
    expect((await loop({ message: "내 할 일 알려 줘" })).ran).toBe(1);
    expect((await loop({ text: "할 일을 보겠습니다." })).ran).toBe(1);
  });
});
