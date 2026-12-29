import {
  assistantTurnText,
  readTurn,
  runDayEval,
  runScenarioTurns,
} from "../dayRun.js";
import { buildDayScenarios } from "../dayScenarios.js";
import { missingOf } from "../dayWorld.js";

const sse = (events) =>
  events
    .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}`)
    .join("\n\n");
const scenario = buildDayScenarios({
  baseMonday: "2026-12-14",
  now: Date.parse("2026-12-14T08:00:00+09:00"),
}).find((s) => s.id === "day-context-remind");
const names = missingOf("eco-report").join(", ");

describe("하루 평가 실행", () => {
  test("SSE에서 done과 부른 도구를 꺼낸다", () => {
    const raw = sse([
      ["step", { message: "확인 중" }],
      ["tool", { name: "get_form_submission_status", status: "running" }],
      ["tool", { name: "get_form_submission_status", status: "done" }],
      ["done", { message: names }],
    ]);
    expect(readTurn(raw)).toEqual({
      done: { message: names },
      tools: ["get_form_submission_status"],
      error: "",
    });
    expect(readTurn(sse([["error", { message: "모델 오류" }]]))).toMatchObject({
      done: null,
      error: "모델 오류",
    });
    expect(readTurn("<html>", 502)).toMatchObject({
      done: null,
      error: "HTTP 502",
    });
  });

  test("다음 턴 history에 앞 턴 답과 초안·카드를 넘긴다", async () => {
    const bodies = [];
    const answers = [
      sse([["done", { message: names }]]),
      sse([
        [
          "done",
          {
            message: "보낼게요",
            confirmation: {
              tool: "send_direct_message",
              summary: `${names}에게 12월 16일 마감 안내`,
            },
          },
        ],
      ]),
    ];
    const fetchFn = async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      return { status: 200, text: async () => answers[bodies.length - 1] };
    };
    const runs = await runScenarioTurns(scenario, { fetchFn, seasonId: "s1" });
    expect(runs).toHaveLength(2);
    expect(bodies[0]).toMatchObject({
      season: "s1",
      skill: "agent",
      persist: false,
      history: [],
    });
    expect(bodies[1].history).toEqual([
      { role: "user", content: scenario.turns[0].message },
      { role: "assistant", content: names },
    ]);
    expect(assistantTurnText(runs[1].done)).toContain("[확인 요청]");
  });

  test("턴이 실패하면 거기서 멈추고 채점은 남은 턴을 실행 안 됨으로 본다", async () => {
    const fetchFn = async () => ({
      status: 500,
      text: async () => sse([["error", { message: "boom" }]]),
    });
    const { summary, results, packets } = await runDayEval([scenario], {
      fetchFn,
      seasonId: "s1",
    });
    expect(results[0].turns[0].reasons[0]).toContain("boom");
    expect(results[0].turns[1].reasons).toEqual(["실행 안 됨"]);
    expect(summary.passRate).toBe(0);
    expect(packets[0]).toContain("boom");
  });
});
