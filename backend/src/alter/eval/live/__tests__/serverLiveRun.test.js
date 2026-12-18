import { createLiveRuns, summaryView } from "../serverLiveRun.js";

describe("summaryView 문제별 비용", () => {
  it("모델 호출 수와 부른 도구 이름만 싣고 답 원문은 싣지 않는다", () => {
    const doc = {
      _id: "r1",
      set: "baseline",
      status: "done",
      caseIds: ["a"],
      results: [
        {
          id: "a",
          pass: true,
          alt: 2.5,
          tokens: 25000,
          answer: "답 원문",
          turns: [{ cost: [{ stage: "loop" }, { stage: "loop" }, { stage: "review" }], tools: [{ name: "get_my_courses" }, { name: "find_settings", code: "NOT_FOUND" }] }],
        },
      ],
    };
    const view = summaryView(doc);
    expect(view.costs).toEqual([{ id: "a", alt: 2.5, pass: true, calls: 3, tools: ["get_my_courses", "find_settings:NOT_FOUND"] }]);
    expect(JSON.stringify(view)).not.toContain("답 원문");
  });
});

describe("summaryView 강도 비교 숫자", () => {
  it("회차 설정·턴 시간·업무별 통과를 싣는다", () => {
    const doc = {
      _id: "r2",
      set: "baseline",
      status: "done",
      ai: { model: "gpt-6-luna", effort: "high" },
      caseIds: ["a", "b"],
      results: [
        { id: "a", domain: "doc", family: "quality", pass: true, alt: 1, tokens: 10000, turns: [{ ms: 4000 }] },
        { id: "b", domain: "doc", family: "count", pass: false, alt: 1, tokens: 10000, reasons: ["x"], turns: [{ ms: 2000 }, { ms: 6000 }] },
      ],
    };
    const view = summaryView(doc);
    expect(view.ai).toEqual({ model: "gpt-6-luna", effort: "high" });
    expect(view.time).toEqual({ turns: 3, avgMs: 4000, p50Ms: 4000, p90Ms: 6000 });
    expect(view.byDomain).toEqual({ doc: { cases: 2, passed: 1 } });
    expect(view.byFamily).toEqual({ quality: { cases: 1, passed: 1 }, count: { cases: 1, passed: 0 } });
    expect(view.costs.map((c) => c.ms)).toEqual([4000, 8000]);
  });
});

describe("createLiveRuns 회차 설정", () => {
  const store = () => {
    const docs = new Map();
    return {
      docs,
      create: async (_a, doc) => {
        const one = { ...doc, _id: `d${docs.size + 1}` };
        docs.set(one._id, one);
        return one;
      },
      update: async (_a, id, { set = {}, push = null }) => {
        const one = docs.get(id);
        Object.assign(one, set);
        if (push?.results) one.results = [...(one.results || []), push.results];
      },
      get: async (_a, id) => docs.get(id) || null,
      lastFinished: async () => null,
      countSince: async () => 0,
    };
  };

  it("모든 턴에 회차의 ai를 넘기고 기록에 남긴다", async () => {
    const seen = [];
    const s = store();
    const runs = createLiveRuns({
      loadSet: () => ({ cases: [{ id: "c1", message: "안녕", expect: {} }] }),
      store: s,
      runTurn: async (args) => {
        seen.push(args.ai);
        return { done: { message: "네" }, error: "" };
      },
    });
    const { view, finished } = await runs.start({ academyId: "a", user: {}, seasonId: "s", set: "baseline", ai: { model: "gpt-6-luna", effort: "low" } });
    await finished;
    expect(view.ai).toEqual({ model: "gpt-6-luna", effort: "low" });
    expect(seen).toEqual([{ model: "gpt-6-luna", effort: "low" }]);
    const all = await runs.status({ academyId: "a", id: view.id, detail: "all" });
    expect(all.detail[0].turns[0].answer).toBe("네");
  });

  it("떨어진 문제만 다시 재기와 ai는 같이 쓰지 않는다", async () => {
    const runs = createLiveRuns({ loadSet: () => ({ cases: [{ id: "c1", message: "x" }] }), store: store(), runTurn: async () => ({}) });
    await expect(runs.start({ academyId: "a", user: {}, seasonId: "s", set: "baseline", failedOnly: true, ai: { effort: "high" } })).rejects.toThrow("FAILED_ONLY_WITH_AI");
  });
});
