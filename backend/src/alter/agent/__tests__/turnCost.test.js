import { createStageTrace } from "../postProcess/index.js";
import { MAX_COST_ROWS, createTurnCost, withNestedCost } from "../turnCost.js";

describe("turn cost rows", () => {
  test("each model call is written with the stage it ran in", async () => {
    const trace = createStageTrace(() => 0);
    const cost = createTurnCost(trace);
    const turn = { systemInstruction: "지시", tools: Array.from({ length: 30 }, (_, i) => ({ name: `t${i}` })), messages: [{ role: "user", content: "안녕" }] };
    const names = turn.tools.map((tool) => tool.name);
    const chars = { sys: 2, tools: JSON.stringify(turn.tools).length, msgs: JSON.stringify(turn.messages).length };
    await trace.run("loop", async () => {
      cost.add({ promptTokens: 12000, candidatesTokens: 80, thoughtsTokens: 20, totalTokens: 12100 }, turn);
      await trace.run("inner", async () => cost.add({ promptTokens: 500, candidatesTokens: 10, totalTokens: 510 }));
      cost.add({ promptTokens: 13000, candidatesTokens: 200, totalTokens: 13200 }, turn);
    });
    cost.add({ promptTokens: 900, candidatesTokens: 30, totalTokens: 930 });
    expect(cost.rows()).toEqual([
      { stage: "loop", in: 12000, out: 100, tools: 30, names, chars },
      { stage: "inner", in: 500, out: 10 },
      { stage: "loop", in: 13000, out: 200, tools: 30, names, chars },
      { stage: "", in: 900, out: 30 },
    ]);
    expect(cost.usage().totalTokens).toBe(12100 + 510 + 13200 + 930);
    expect(cost.reported({ totalTokens: 1000, promptTokens: 900, candidatesTokens: 100 }).totalTokens).toBe(27740);
  });

  test("no usage adds no row, and the row list stays short", () => {
    const cost = createTurnCost(null);
    cost.add(null);
    expect(cost.rows()).toEqual([]);
    for (let i = 0; i < MAX_COST_ROWS + 5; i += 1) cost.add({ promptTokens: 1, totalTokens: 1 });
    expect(cost.rows()).toHaveLength(MAX_COST_ROWS);
    expect(cost.usage().totalTokens).toBe(MAX_COST_ROWS + 5);
  });

  test("model cost inside tools becomes one row", () => {
    expect(withNestedCost([], null)).toEqual([]);
    expect(withNestedCost([{ stage: "loop", in: 1, out: 1 }], { promptTokens: 300, candidatesTokens: 50, totalTokens: 350 })).toEqual([
      { stage: "loop", in: 1, out: 1 },
      { stage: "tools", in: 300, out: 50 },
    ]);
  });
});
