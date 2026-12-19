import { runEvalCase } from "../../src/alter/eval/live/caseRun.js";
import { inProcessTurn } from "../../src/alter/eval/live/inProcessTurn.js";
import { createLiveRuns, kstDayStart, parseOnly, stageCost, summaryView, toolLoad } from "../../src/alter/eval/live/serverLiveRun.js";

const CASES = [
  { id: "a", domain: "lookup", message: "첫 질문", expect: { includes: ["좋아요"] } },
  { id: "b", domain: "lookup", message: "둘째 질문", expect: { includes: ["좋아요"] } },
  { id: "c", domain: "lookup", turns: ["한 번", "두 번"], expect: { includes: ["좋아요"] } },
];

const memoryStore = () => {
  const docs = new Map();
  let n = 0;
  return {
    docs,
    create: async (_a, doc) => {
      n += 1;
      const saved = { _id: `run${n}`, createdAt: new Date(), ...doc, results: [...(doc.results || [])] };
      docs.set(saved._id, saved);
      return { ...saved };
    },
    update: async (_a, id, { set = {}, push = null }) => {
      const doc = docs.get(id);
      Object.assign(doc, set);
      if (push?.results) doc.results.push(push.results);
    },
    get: async (_a, id) => (docs.has(id) ? { ...docs.get(id) } : null),
    lastFinished: async (_a, set) => [...docs.values()].filter((d) => d.set === set && d.status === "done").pop() || null,
    countSince: async (_a, since) => [...docs.values()].filter((d) => d.createdAt >= since).length,
  };
};

/** 질문에 "둘째"가 있으면 떨어지는 답을, 아니면 붙는 답을 준다. */
const fakeTurn = (calls) => async ({ message, history }) => {
  calls.push({ message, history: history.length });
  const answer = message.includes("둘째") ? "모르겠어요" : "좋아요";
  const tools = message.includes("둘째") ? [{ name: "read_x", summary: "모르겠어요", code: "NOT_FOUND" }, { name: "w", summary: "", code: "모르겠어요 글" }] : [];
  return { done: { message: answer, tokenUsage: { total: 14000 }, cost: [{ stage: "loop", in: 13900, out: 100, cached: 7000 }], model: "m" }, error: "", tools, ...(tools.length ? { toolErrors: ["create_activity"] } : {}) };
};

describe("server-side Alter measurement runs", () => {
  test("a case runs every turn, passes the real answer forward, and counts cached tokens", async () => {
    const calls = [];
    const turn = fakeTurn(calls);
    const result = await runEvalCase(CASES[2], (message, history) => turn({ message, history }));
    expect(calls).toEqual([{ message: "한 번", history: 0 }, { message: "두 번", history: 2 }]);
    expect(result.pass).toBe(true);
    expect(result.tokens).toBe(28000);
    expect(result.cached).toBe(14000);
  });

  test("a run stores answers on the server and its public view has only numbers and failure reasons", async () => {
    const store = memoryStore();
    const calls = [];
    const runs = createLiveRuns({ loadSet: () => ({ cases: CASES }), store, runTurn: fakeTurn(calls) });
    const { view, finished } = await runs.start({ academyId: "x", user: { _id: "u" }, seasonId: "s", set: "baseline" });
    expect(view.status).toBe("running");
    await finished;
    const status = await runs.status({ academyId: "x", id: view.id });
    expect(status).toMatchObject({ status: "done", total: 3, done: 3, passed: 2, runAlt: 5.6, cachedShare: 50 });
    // 떨어진 문제의 도구 차례는 이름과 코드만(글로 된 오류는 「오류」, 실행부터 막힌 것은 「막힘」).
    expect(status.failures).toEqual([{ id: "b", alt: 1.4, reasons: ["빠진 말: 좋아요"], calls: ["read_x:NOT_FOUND", "w:오류", "create_activity:막힘"] }]);
    expect(JSON.stringify(status)).not.toContain("모르겠어요");
    const detail = await runs.status({ academyId: "x", id: view.id, detail: true });
    expect(detail.detail[0].turns[0].answer).toBe("모르겠어요");
    // detail=all(봉인해 따로 읽는 것)은 오류로 돌아온 도구의 까닭 글까지 준다.
    const all = await runs.status({ academyId: "x", id: view.id, detail: "all" });
    expect(all.detail.find((r) => r.id === "b").turns[0].tools).toEqual([{ name: "read_x", code: "NOT_FOUND", summary: "모르겠어요" }, { name: "w", code: "모르겠어요 글", summary: "" }]);
    expect(store.docs.get(view.id).results[0].packet).toBeUndefined();
  });

  test("failedOnly re-runs only the cases that failed last time and reuses the passing results", async () => {
    const store = memoryStore();
    const calls = [];
    const runs = createLiveRuns({ loadSet: () => ({ cases: CASES }), store, runTurn: fakeTurn(calls) });
    await (await runs.start({ academyId: "x", user: {}, seasonId: "s", set: "baseline" })).finished;
    calls.length = 0;
    const second = await runs.start({ academyId: "x", user: {}, seasonId: "s", set: "baseline", failedOnly: true });
    await second.finished;
    expect(calls.map((c) => c.message)).toEqual(["둘째 질문"]);
    const status = await runs.status({ academyId: "x", id: second.view.id });
    expect(status).toMatchObject({ total: 3, done: 3, reused: 2, passed: 2, runAlt: 1.4 });
  });

  test("one run at a time per academy, a daily cap, and a stopped run is shown as interrupted and resumes", async () => {
    let clock = Date.parse("2026-12-18T01:00:00Z");
    const store = memoryStore();
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    const runTurn = async (args) => {
      await gate;
      return fakeTurn([])(args);
    };
    const runs = createLiveRuns({ loadSet: () => ({ cases: CASES }), store, runTurn, dailyCap: 2, now: () => clock });
    const first = await runs.start({ academyId: "x", user: {}, seasonId: "s", set: "baseline" });
    await expect(runs.start({ academyId: "x", user: {}, seasonId: "s", set: "baseline" })).rejects.toMatchObject({ code: "RUN_IN_PROGRESS" });
    release();
    await first.finished;
    await (await runs.start({ academyId: "x", user: {}, seasonId: "s", set: "baseline" })).finished;
    await expect(runs.start({ academyId: "x", user: {}, seasonId: "s", set: "baseline" })).rejects.toMatchObject({ code: "DAILY_CAP_REACHED" });

    // 반영으로 서버가 다시 뜬 것처럼: 다른 프로세스(새 runs)에서 돌던 회차는 멈춘 회차로 보이고 남은 문제만 잇는다.
    store.docs.get(first.view.id).status = "running";
    store.docs.get(first.view.id).results = store.docs.get(first.view.id).results.slice(0, 1);
    const restarted = createLiveRuns({ loadSet: () => ({ cases: CASES }), store, runTurn: fakeTurn([]), now: () => clock });
    clock += 5 * 60 * 1000;
    expect((await restarted.status({ academyId: "x", id: first.view.id })).status).toBe("interrupted");
    await (await restarted.start({ academyId: "x", user: {}, resume: first.view.id })).finished;
    expect(await restarted.status({ academyId: "x", id: first.view.id })).toMatchObject({ status: "done", done: 3 });
  });

  test("the in-process turn reads the same SSE events the HTTP client reads", async () => {
    const handler = async (req, res) => {
      expect(req.body).toMatchObject({ skill: "agent", persist: false, season: "s" });
      res.flushHeaders();
      res.write(`event: tool\ndata: ${JSON.stringify({ name: "get_my_day", status: "done", summary: "오늘 수업 3" })}\n\n`);
      res.write(`event: tool\ndata: ${JSON.stringify({ name: "manage_board", status: "done", summary: "하지 않음", code: "INVALID_INPUT", why: "보드 이름이 필요해요" })}\n\n`);
      res.write(`event: done\ndata: ${JSON.stringify({ message: "답", toolSteps: 1 })}\n\n`);
      res.end();
    };
    const out = await inProcessTurn(handler)({ user: {}, seasonId: "s", message: "m", history: [], context: {} });
    expect(out.done.message).toBe("답");
    expect(out.tools).toEqual([{ name: "get_my_day", summary: "오늘 수업 3" }, { name: "manage_board", summary: "하지 않음", code: "INVALID_INPUT", why: "보드 이름이 필요해요" }]);
    const refused = await inProcessTurn(async (_req, res) => res.status(403).send({ code: "FORBIDDEN", message: "권한 없음" }))({ user: {}, seasonId: "s", message: "m", history: [], context: {} });
    expect(refused).toMatchObject({ done: null, error: "권한 없음" });
  });

  test("stage cost adds calls and tokens per stage, later calls in a turn apart, biggest input first", () => {
    const results = [
      { turns: [{ cost: [{ stage: "loop", in: 13000, out: 200, cached: 0, chars: { sys: 7000, tools: 12000, msgs: 3000 } }, { stage: "loop", in: 14000, out: 300, cached: 12000, chars: { sys: 7000, tools: 12000, msgs: 5000 } }] }] },
      { turns: [{ cost: [{ stage: "review", in: 3000, out: 900, cached: 0 }] }, { cost: [{ stage: "loop", in: 13000, out: 100, cached: 0 }] }] },
    ];
    expect(stageCost(results)).toEqual([
      { stage: "loop", calls: 2, in: 26000, out: 300, cached: 0, avgChars: { sys: 7000, tools: 12000, msgs: 3000 } },
      { stage: "loop·이어서", calls: 1, in: 14000, out: 300, cached: 12000, avgChars: { sys: 7000, tools: 12000, msgs: 5000 } },
      { stage: "review", calls: 1, in: 3000, out: 900, cached: 0 },
    ]);
  });

  test("tool load counts each call's tools that the turn never called, most idle first", () => {
    const results = [
      { turns: [{ tools: [{ name: "get_my_day" }], cost: [{ stage: "loop", names: ["get_my_day", "manage_schedule", "remember"] }, { stage: "loop", names: ["get_my_day", "manage_schedule"] }] }] },
      { turns: [{ tools: [], toolErrors: ["remember"], cost: [{ stage: "loop", names: ["get_my_day", "manage_schedule", "remember"] }, { stage: "review" }] }] },
    ];
    expect(toolLoad(results)).toEqual([
      { name: "manage_schedule", loaded: 3, idle: 3, called: 0 },
      { name: "get_my_day", loaded: 3, idle: 1, called: 1 },
      { name: "remember", loaded: 2, idle: 1, called: 1 },
    ]);
  });

  test("helpers: only ids are cleaned, the day starts at KST midnight, a stale running view is interrupted", () => {
    expect(parseOnly("a, b,../x,c")).toEqual(["a", "b", "c"]);
    expect(kstDayStart(Date.parse("2026-12-18T16:00:00Z")).toISOString()).toBe("2026-12-18T15:00:00.000Z");
    expect(summaryView({ _id: "r", status: "running", caseIds: [], results: [] }, { stale: true }).status).toBe("interrupted");
  });
});
