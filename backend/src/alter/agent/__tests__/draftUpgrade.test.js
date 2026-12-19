import { callsUpperTool, toolTierOf, upgradeStep } from "../draftUpgrade.js";
import { createTurnCost } from "../turnCost.js";

const tools = [{ name: "write_document", modelTier: "upper" }, { name: "get_my_courses", modelTier: "base" }];
const tierOf = toolTierOf(tools);
const docStep = { text: "", toolCalls: [{ name: "write_document", args: { body: "짧은 초안" } }], usage: { promptTokens: 100, candidatesTokens: 10, totalTokens: 110 } };
const readStep = { text: "", toolCalls: [{ name: "get_my_courses", args: {} }], usage: { promptTokens: 100, candidatesTokens: 5, totalTokens: 105 } };

describe("결과물 걸음 승급(#2179)", () => {
  test("결과물 도구를 부른 걸음만 승급 대상", () => {
    expect(callsUpperTool(docStep, tierOf)).toBe(true);
    expect(callsUpperTool(readStep, tierOf)).toBe(false);
    expect(callsUpperTool({ text: "답" }, tierOf)).toBe(false);
  });

  test("승급하면 승급 모델 결과를 쓰고 그 비용을 모델 꼬리표로 따로 센다", async () => {
    const logged = [];
    const counted = [];
    const better = { text: "", toolCalls: [{ name: "write_document", args: { body: "더 좋은 초안" } }], usage: { promptTokens: 100, candidatesTokens: 40, totalTokens: 140 } };
    const out = await upgradeStep({
      result: docStep,
      tierOf,
      upgrade: async () => ({ model: "gpt-5.6-luna", log: (usage, err) => logged.push({ usage, err }) }),
      call: async (model) => (model === "gpt-5.6-luna" ? better : docStep),
      count: (usage, model) => counted.push({ usage, model }),
    });
    expect(out.upgradedTo).toBe("gpt-5.6-luna");
    expect(out.toolCalls[0].args.body).toBe("더 좋은 초안");
    expect(counted).toEqual([{ usage: better.usage, model: "gpt-5.6-luna" }]);
    expect(logged).toEqual([{ usage: better.usage, err: undefined }]);
  });

  test("읽기 걸음·승급 대상 없음·승급 실패는 학원 모델 결과 그대로", async () => {
    const call = jest.fn();
    expect(await upgradeStep({ result: readStep, tierOf, upgrade: async () => ({ model: "x" }), call, count: () => {} })).toBe(readStep);
    expect(await upgradeStep({ result: docStep, tierOf, upgrade: async () => null, call, count: () => {} })).toBe(docStep);
    expect(await upgradeStep({ result: docStep, tierOf, upgrade: undefined, call, count: () => {} })).toBe(docStep);
    expect(call).not.toHaveBeenCalled();
    const logged = [];
    const failed = await upgradeStep({
      result: docStep,
      tierOf,
      upgrade: async () => ({ model: "gpt-5.6-luna", log: (usage, err) => logged.push(err?.message) }),
      call: async () => {
        throw new Error("model not found");
      },
      count: () => {},
    });
    expect(failed).toBe(docStep);
    expect(logged).toEqual(["model not found"]);
  });

  test("승급 모델이 빈 걸음을 내면 학원 모델 걸음을 쓴다", async () => {
    const out = await upgradeStep({ result: docStep, tierOf, upgrade: async () => ({ model: "m" }), call: async () => ({ text: " ", toolCalls: [] }), count: () => {} });
    expect(out).toBe(docStep);
  });

  test("턴 비용: 전체는 둘 다, base는 학원 모델 몫만(사용 기록 이중 계산 막기)", () => {
    const cost = createTurnCost(null);
    cost.add(docStep.usage);
    cost.add({ promptTokens: 100, candidatesTokens: 40, totalTokens: 140 }, null, "gpt-5.6-luna");
    expect(cost.usage().totalTokens).toBe(250);
    expect(cost.base().totalTokens).toBe(110);
    expect(cost.rows()[1].model).toBe("gpt-5.6-luna");
  });
});
