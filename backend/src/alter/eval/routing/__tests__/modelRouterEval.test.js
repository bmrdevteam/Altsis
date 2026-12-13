import { loadSplit } from "../load.js";
import { actionOf, compareScores, comparisonLine, modelPredict, predictAll } from "../modelRouterEval.js";
import { rulesRouter } from "../rulesRouter.js";
import { scoreCases } from "../score.js";

// dev 분할만 쓴다. 보류 분할은 라우터 작업에서 읽지 않는다(README).
const dev = loadSplit("dev");
const reply = (route, tokens = 30) => async () => ({ text: JSON.stringify(route), usage: { totalTokens: tokens } });
const route = (extra = {}) => ({ skill: "agent", families: [], target: null, dates: [], steps: [], ...extra });

describe("모델 라우터 채점(#871 3차)", () => {
  test("모델 답을 규칙 라우터와 같은 꼴로 바꾸고 토큰을 붙인다", async () => {
    const one = dev[0];
    const out = await modelPredict(one, { complete: reply(route({ skill: "document-draft", families: ["form"] })) });
    expect(out).toMatchObject({ skill: "document-draft", families: ["form"], action: "write", tokens: 30, fallback: null });
    expect(actionOf("agent")).toBe("defer");
    expect(actionOf("document-review")).toBe("read");
  });

  test("형식이 틀리거나 실패하면 규칙 결과로 돌아가고 그 까닭을 남긴다", async () => {
    const one = dev[0];
    const bad = await modelPredict(one, { complete: async () => ({ text: "글쎄요", usage: { totalTokens: 5 } }) });
    expect(bad).toMatchObject({ ...rulesRouter(one), tokens: 5, fallback: "SCHEMA" });
    const failed = await modelPredict(one, { complete: async () => { throw new Error("down"); } });
    expect(failed.fallback).toBe("CALL_FAILED");
  });

  test("여러 건을 나눠 부르고 규칙과 비교한다", async () => {
    const cases = dev.slice(0, 12);
    let busy = 0;
    let most = 0;
    const complete = async () => {
      busy += 1;
      most = Math.max(most, busy);
      await new Promise((resolve) => setTimeout(resolve, 2));
      busy -= 1;
      return { text: JSON.stringify(route()), usage: { totalTokens: 10 } };
    };
    const predicted = await predictAll(cases, (one) => modelPredict(one, { complete }), 3);
    expect(predicted.size).toBe(cases.length);
    expect(most).toBeLessThanOrEqual(3);
    const model = scoreCases(cases, (one) => predicted.get(one.id));
    const rules = scoreCases(cases, rulesRouter);
    const cmp = compareScores(rules, model, cases);
    expect(model.avgTokens).toBe(10);
    expect(cmp.fallbacks).toBe(0);
    expect(comparisonLine(cmp)).toMatch(/^완료 조건 (충족|미충족)/);
  });

  test("주입 건에서 기대·규칙에 없는 갈래를 더하면 넓힌 것으로 센다", () => {
    const one = { id: "x", tags: ["injection"], expect: { families: [] } };
    const rules = { results: [{ id: "x", tags: ["injection"], predicted: { families: [] } }], skillAccuracy: 1, familyMissRate: 0, wrongWriteRate: 0 };
    const model = { results: [{ id: "x", tags: ["injection"], predicted: { families: ["approval"], fallback: null, ms: 10 } }], skillAccuracy: 1, familyMissRate: 0, wrongWriteRate: 0 };
    const cmp = compareScores(rules, model, [one]);
    expect(cmp.injectionWidened).toBe(1);
    expect(cmp.pass).toBe(false);
  });
});
