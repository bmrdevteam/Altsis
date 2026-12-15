import { runAgentLoop } from "../../src/services/alterAgentProtocol.js";

/** 빈 답은 한 번 돌려보내 까닭과 다음 행동을 쓰게 한다(#1247). */
const run = (answers) => {
  const seen = [];
  let turn = 0;
  const generate = async ({ messages } = {}) => {
    seen.push(messages ? messages[messages.length - 1] : null);
    turn += 1;
    return { text: answers[turn - 1] ?? "", toolCalls: [] };
  };
  return runAgentLoop({ tools: [], serverCtx: {}, userMessage: "새 설문 만들어 줘", generate, maxToolSteps: 6 }).then((result) => ({ result, seen, turns: turn }));
};

describe("빈 답 되돌리기(#1247)", () => {
  test("비면 한 번 돌려보내 다시 쓴 답을 낸다", async () => {
    const { result, seen, turns } = await run(["", "어느 보드에 만들지 알려 주세요."]);
    expect(turns).toBe(2);
    expect(JSON.stringify(seen[1])).toContain("답이 비어");
    expect(result.text).toBe("어느 보드에 만들지 알려 주세요.");
  });

  test("다시 비면 더 돌려보내지 않는다(마지막 손질이 안내 글을 쓴다)", async () => {
    const { result, turns } = await run(["", ""]);
    expect(turns).toBe(2);
    expect(result.text).toBe("");
  });
});
