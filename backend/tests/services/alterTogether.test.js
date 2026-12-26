import { runAgentLoop } from "../../src/services/alterAgentProtocol.js";

const serverCtx = { academyId: "ac", seasonId: "s", user: { _id: "u", userId: "t", auth: "teacher" }, school: { _id: "sc" } };

describe("실행 고리: 한 답에서 함께 부른 검색(2026-12-26 web2 측정)", () => {
  test("동시에 시작하고, 결과는 부른 차례대로 모델에게 준다", async () => {
    const log = [];
    const waits = { 가: 30, 나: 5 };
    let seen = null;
    const result = await runAgentLoop({
      tools: [
        {
          name: "web_search", label: "웹 검색", description: "검색", readOnly: true, together: true,
          execute: async (_ctx, { query }) => {
            log.push(`시작 ${query}`);
            await new Promise((done) => setTimeout(done, waits[query]));
            log.push(`끝 ${query}`);
            return { summary: `${query} 결과`, results: [] };
          },
        },
      ],
      serverCtx,
      userMessage: "가와 나를 조사해 줘",
      generate: async ({ messages }) => {
        const results = messages.filter((row) => row.role === "tool");
        if (results.length) {
          seen = results.map((row) => [row.toolCallId, row.content]);
          return { text: "가와 나를 찾아 정리했습니다." };
        }
        return { text: "", toolCalls: ["가", "나"].map((query) => ({ id: query, name: "web_search", arguments: { query } })) };
      },
    });
    expect(log).toEqual(["시작 가", "시작 나", "끝 나", "끝 가"]);
    expect(seen.map(([id]) => id)).toEqual(["가", "나"]);
    expect(seen[0][1]).toContain("가 결과");
    expect(result.toolSteps).toBe(2);
  });
});
