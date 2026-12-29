import { runAgentLoop } from "../../src/services/alterAgentProtocol.js";
import { stated } from "../../src/alter/core/counts.js";

/** 도구가 낸 사실을 답이 빠뜨리면 코드가 답 끝에 붙이지 않고 모델이 답 안에 넣어 다시 쓴다(2026-12-12 재측정). */
const run = ({ answers, userMessage = "이번 주에 뭐부터 하면 좋을까?" }) => {
  const seen = [];
  let turn = 0;
  const generate = async ({ messages } = {}) => {
    seen.push(messages ? messages[messages.length - 1] : null);
    turn += 1;
    if (turn === 1) return { text: "", toolCalls: [{ id: "c1", name: "get_my_day", arguments: {} }] };
    return { text: answers[turn - 2] ?? "끝", toolCalls: [] };
  };
  const execute = async () => ({
    summary: "이번 주 정리",
    mustSay: [stated("다가오는 일", "12월 16일(수)~18일(금) 2학기 기말고사(학교)")], // 답이 지킬 사실은 mustSay 모양 하나로만 받는다(계획 4단계)
  });
  return runAgentLoop({
    tools: [{ name: "get_my_day", label: "하루 정리", readOnly: true, parameters: { type: "object" }, description: "", execute }],
    serverCtx: {},
    userMessage,
    generate,
    maxToolSteps: 6,
  }).then((result) => ({ result, seen, turns: turn }));
};

describe("답이 빠뜨린 사실", () => {
  test("한 번 돌려보내 모델이 답 안에 넣어 다시 쓴다", async () => {
    const { result, turns } = await run({
      answers: ["2학기 평가 입력부터 하세요.", "12월 16일(수)~18일(금) 2학기 기말고사 전에 평가 입력부터 하세요."],
    });
    expect(turns).toBe(3);
    expect(result.text).toBe("12월 16일(수)~18일(금) 2학기 기말고사 전에 평가 입력부터 하세요.");
  });

  test("다시 써도 빠졌으면 코드가 붙이지 않고 모델 답 그대로 둔다", async () => {
    const { result, turns } = await run({ answers: ["2학기 평가 입력부터 하세요.", "2학기 평가 입력을 먼저 하세요."] });
    expect(turns).toBe(3);
    expect(result.text).toBe("2학기 평가 입력을 먼저 하세요.");
    expect(result.text).not.toContain("다가오는 일");
  });

  test("이미 말했으면 돌려보내지 않는다", async () => {
    const { result, turns } = await run({ answers: ["12/16~18 2학기 기말고사 전에 평가 입력부터 하세요."] });
    expect(turns).toBe(2);
    expect(result.text).toContain("기말고사");
  });

  test("답이 다루지 않은 도구의 사실이면 돌려보내지 않는다(#705)", async () => {
    const { turns } = await run({ answers: ["평가 입력부터 하세요."] });
    expect(turns).toBe(2);
  });

  test("영어 턴은 돌려보내지 않는다", async () => {
    const { turns } = await run({ answers: ["Start with 2학기 grading."], userMessage: "What should I do first this week?" });
    expect(turns).toBe(2);
  });
});
