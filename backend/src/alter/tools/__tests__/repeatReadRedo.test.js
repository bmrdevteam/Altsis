import { runAgentLoop } from "../../../services/alterAgentProtocol.js";

const loop = (execute, calls) => {
  let turn = 0;
  const generate = async () => {
    const next = calls[turn];
    turn += 1;
    if (!next) return { text: "끝", toolCalls: [] };
    return { text: "", toolCalls: [{ id: `c${turn}`, name: "write_document", arguments: next }] };
  };
  return runAgentLoop({
    tools: [{ name: "write_document", label: "문서 작성", readOnly: true, parameters: { type: "object" }, description: "", execute }],
    serverCtx: {},
    userMessage: "이 문서에서 준비물만 바꿔 줘",
    generate,
    maxToolSteps: 6,
  });
};

describe("같은 인자로 다시 부른 읽기 도구", () => {
  test("redo로 돌려보낸 호출은 같은 인자로 다시 부르면 실행한다(#754)", async () => {
    let runs = 0;
    const execute = async () => {
      runs += 1;
      if (runs === 1) return { summary: "다시", error: "다시 고치세요", redo: true };
      return { summary: "작성", draft: { kind: "document", title: "안내", content: "본문" } };
    };
    const args = { title: "안내", content: "본문" };
    const result = await loop(execute, [args, args]);
    expect(runs).toBe(2);
    expect(result.draft).toMatchObject({ title: "안내" });
  });

  test("성공한 읽기를 같은 인자로 되풀이하면 실행하지 않는다(#705)", async () => {
    let runs = 0;
    const execute = async () => {
      runs += 1;
      return { summary: "읽음" };
    };
    const args = { title: "a", content: "b" };
    await loop(execute, [args, args]);
    expect(runs).toBe(1);
  });
});
