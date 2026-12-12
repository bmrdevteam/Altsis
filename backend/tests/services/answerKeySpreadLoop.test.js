import { runAgentLoop } from "../../src/services/alterAgentProtocol.js";

/** 정답 위치가 겹친 답은 한 번 돌려보내 모델이 다시 쓴다. 코드는 답을 고치거나 덧붙이지 않는다(#893). */
const run = ({ answers, userMessage = "객관식 3문항 만들어줘. 정답 위치는 서로 다르게." }) => {
  const seen = [];
  let turn = 0;
  const generate = async ({ messages } = {}) => {
    seen.push(messages ? messages[messages.length - 1] : null);
    turn += 1;
    return { text: answers[turn - 1] ?? "끝", toolCalls: [] };
  };
  return runAgentLoop({ tools: [], serverCtx: {}, userMessage, generate, maxToolSteps: 6 }).then((result) => ({
    result,
    seen,
    turns: turn,
  }));
};

const SAME = "1번 정답: ②\n2번 정답: ③\n3번 정답: ③";
const FIXED = "1번 정답: ②\n2번 정답: ③\n3번 정답: ①";

describe("정답 위치 겹침 되돌리기(#893)", () => {
  test("겹치면 한 번 돌려보내 다시 쓴 답을 낸다", async () => {
    const { result, seen, turns } = await run({ answers: [SAME, FIXED] });
    expect(turns).toBe(2);
    expect(JSON.stringify(seen[1])).toContain("겹칩니다");
    expect(result.text).toBe(FIXED);
  });

  test("다시 써도 겹치면 더 돌려보내지 않고 모델 답 그대로 둔다", async () => {
    const { result, turns } = await run({ answers: [SAME, SAME] });
    expect(turns).toBe(2);
    expect(result.text).toBe(SAME);
  });

  test("요청이 없으면 돌려보내지 않는다", async () => {
    const { turns } = await run({ answers: [SAME], userMessage: "객관식 3문항 만들어줘" });
    expect(turns).toBe(1);
  });
});
