import { jest } from "@jest/globals";
import { logger } from "../../../log/logger.js";
import { runAlterAgent } from "../runAlterAgent.js";
import { FINAL_TEXT_STEP, POST_STEPS, createStageTrace, runSteps } from "../postProcess/index.js";

const usage = { promptTokens: 1, candidatesTokens: 1, thoughtsTokens: 0, totalTokens: 2 };

// 후처리 단계 수 상한(계획 6단계). 답 뒤 덧붙이기 대신 턴 앞 사실·도구 결과·서버 상태로 옮기는 중이라 늘리지 않는다.
// 새 단계를 더하려면 다른 단계를 하나 빼야 한다. 단계를 뺐으면 이 수도 같이 낮춘다(다시 늘지 않게).
const POST_STEP_LIMIT = 11;

describe("후처리 단계 목록(#875)", () => {
  test("후처리 단계 수는 상한을 넘지 않고, 줄면 상한도 낮춘다(계획 6단계)", () => {
    expect(POST_STEPS.length).toBe(POST_STEP_LIMIT);
  });


  test("단계 이름은 겹치지 않고, 모델을 부르는 단계는 needsModel로 표시된다", () => {
    const names = POST_STEPS.map((step) => step.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual([
      "candidate-card",
      "inline-draft",
      "review-draft",
      "stray-script",
      "advice-contract",
      "polish-draft",
      "document-sender",
      "drop-draft-echo",
      "day-answer",
      "outcome-check",
      "outcome-audit",
    ]);
    expect(POST_STEPS.filter((step) => step.needsModel).map((step) => step.name)).toEqual([
      "review-draft",
      "stray-script",
      "advice-contract",
      "outcome-check",
    ]);
    expect(FINAL_TEXT_STEP.needsModel).toBe(false);
  });

  test("runSteps는 순서대로 돌리고, 조건이 맞지 않는 단계는 건너뛴 줄로 남긴다", async () => {
    let calls = 0;
    const trace = createStageTrace(() => calls);
    const steps = [
      { name: "a", needsModel: false, run: (s) => ({ ...s, seen: [...s.seen, "a"] }) },
      { name: "b", needsModel: true, applies: () => false, run: (s) => ({ ...s, seen: [...s.seen, "b"] }) },
      {
        name: "c",
        needsModel: true,
        run: async (s) => {
          calls += 2;
          return { ...s, seen: [...s.seen, "c"] };
        },
      },
    ];
    const out = await runSteps(steps, { seen: [] }, {}, trace);
    expect(out.seen).toEqual(["a", "c"]);
    expect(trace.stages.map(({ name, needsModel, modelCalls, skipped }) => ({ name, needsModel, modelCalls, skipped }))).toEqual([
      { name: "a", needsModel: false, modelCalls: 0, skipped: undefined },
      { name: "b", needsModel: true, modelCalls: 0, skipped: true },
      { name: "c", needsModel: true, modelCalls: 2, skipped: undefined },
    ]);
  });

  test("실패한 단계는 오류 코드와 함께 남고 기록 뒤 그대로 다시 던진다", async () => {
    const spy = jest.spyOn(logger, "error").mockImplementation(() => {});
    try {
      const trace = createStageTrace();
      const boom = Object.assign(new Error("x"), { code: "E_STEP" });
      await expect(trace.run("bad", () => Promise.reject(boom))).rejects.toBe(boom);
      expect(trace.stages[0]).toMatchObject({ name: "bad", error: "E_STEP" });
      expect(spy).toHaveBeenCalledWith("alter agent stage bad failed: E_STEP");
    } finally {
      spy.mockRestore();
    }
  });

  test("runAlterAgent 결과에 단계 기록이 붙는다: 고리, 후처리 단계, 마지막 글 순서", async () => {
    const result = await runAlterAgent({
      ctx: { academy: {} },
      input: { message: "오늘 일정 알려 줘", now: new Date("2026-12-13T01:00:00Z") },
      mode: "chat",
      tools: [],
      provider: { async generate() { return { text: "오늘은 일정이 없습니다.", toolCalls: [], usage }; } },
    });
    const names = result.stages.map((stage) => stage.name);
    expect(names).toEqual(["preload", "loop", ...POST_STEPS.map((step) => step.name), "final-text"]);
    const loop = result.stages[1];
    expect(loop).toMatchObject({ needsModel: true, modelCalls: 1 });
    // 사용자 글은 단계 기록에 들어가지 않는다.
    expect(JSON.stringify(result.stages)).not.toContain("일정");
  });
});
