import { createLiveRuns, summaryView, whyTag } from "../serverLiveRun.js";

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

describe("오류 도구의 까닭 표(#1927)", () => {
  it("까닭 글은 싣지 않고 영문 인자 이름과 지문만 싣는다", () => {
    const tag = whyTag("scope 값은 school, season 가운데 하나여야 합니다.");
    expect(tag).toMatch(/^\(scope,school,season,#[0-9a-f]{6}\)$/);
    expect(tag).not.toMatch(/[가-힣]/);
    expect(whyTag("보드를 만든 뒤에 사람을 넣으세요.")).toMatch(/^\(#[0-9a-f]{6}\)$/);
    expect(whyTag("")).toBe("");
  });

  it("떨어진 문제의 도구 차례에 까닭 표를 붙인다", () => {
    const doc = { _id: "r3", set: "regress", status: "done", caseIds: ["b"], results: [{ id: "b", pass: false, alt: 1, tokens: 1, turns: [{ tools: [{ name: "manage_board", code: "INVALID_INPUT", summary: "하지 않음", why: "쓸 수 없는 인자입니다: visibility." }] }] }] };
    expect(summaryView(doc).failures[0].calls[0]).toMatch(/^manage_board:INVALID_INPUT\(visibility,#[0-9a-f]{6}\)$/);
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

  it("하루 회차 상한은 준 때만 본다", async () => {
    const deps = { loadSet: () => ({ cases: [{ id: "c1", message: "x" }] }), store: { ...store(), countSince: async () => 99 }, runTurn: async () => ({ done: { message: "네" }, error: "" }) };
    const args = { academyId: "a", user: {}, seasonId: "s", set: "baseline" };
    const { finished } = await createLiveRuns(deps).start(args);
    await finished;
    await expect(createLiveRuns({ ...deps, dailyCap: 99 }).start(args)).rejects.toThrow("DAILY_CAP_REACHED");
  });

  it("떨어진 문제만 다시 재기와 ai는 같이 쓰지 않는다", async () => {
    const runs = createLiveRuns({ loadSet: () => ({ cases: [{ id: "c1", message: "x" }] }), store: store(), runTurn: async () => ({}) });
    await expect(runs.start({ academyId: "a", user: {}, seasonId: "s", set: "baseline", failedOnly: true, ai: { effort: "high" } })).rejects.toThrow("FAILED_ONLY_WITH_AI");
  });
});

describe("summaryView 턴 살핌", () => {
  test("probe 문제만 턴마다 살핌 한 줄을 싣는다", () => {
    const probe = { history: { rows: 2, docMarks: 1, webMarks: 1, lastMarkChars: 900 }, prior: { found: false }, app: { found: true, version: 1, chars: 800 }, calls: [{ name: "write_document", chars: 300, page: false }], tools: [{ name: "write_document", status: "done", code: "redo" }], finishes: ["tool_calls", "stop"], loopDraft: null, draft: { kind: "document", docType: "general", version: 1, chars: 200 }, from: "post" };
    const doc = { _id: "r1", set: "regress", status: "done", caseIds: ["p", "q"], results: [{ id: "p", probe: true, pass: false, turns: [{ probe }] }, { id: "q", pass: true, turns: [{ probe }] }] };
    const view = summaryView(doc);
    expect(view.probes).toHaveLength(1);
    expect(view.probes[0].id).toBe("p");
    expect(view.probes[0].turns[0]).toContain("앱 1판(800자)");
    expect(view.probes[0].turns[0]).toContain("돌려보냄 write_document:redo");
    expect(view.probes[0].turns[0]).toContain("초안 general 1판(post)");
  });
});
