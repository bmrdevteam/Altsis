import { loadSplit } from "../load.js";
import { COOLDOWN_MS, ROUTING_RUN_FEATURE, createRoutingRuns } from "../serverRun.js";

// dev 분할만 쓴다. 보류 분할은 라우터 작업에서 읽지 않는다(README).
const dev = loadSplit("dev").slice(0, 8);
const KEY = "test-key-value-1234";
const route = { skill: "agent", families: [], target: null, dates: [], steps: [] };

const setup = (extra = {}) => {
  let clock = 1000;
  const calls = [];
  const usage = [];
  const runs = createRoutingRuns({
    loadSettings: async () => ({ provider: "openai", apiKey: KEY, model: "small-model" }),
    makeComplete: (settings) => async (req) => {
      calls.push({ settings, req });
      return { text: JSON.stringify(route), usage: { totalTokens: 10, promptTokens: 8, candidatesTokens: 2 } };
    },
    loadCases: () => dev,
    logUsage: async (academyId, entry) => usage.push({ academyId, entry }),
    now: () => clock,
    ...extra,
  });
  return { runs, calls, usage, tick: (ms) => (clock += ms) };
};

describe("서버 라우터 채점(#872)", () => {
  test("학원 키로 돌리고 숫자만 남기며 키는 상태에 없다", async () => {
    const { runs, calls, usage } = setup();
    const { view, finished } = await runs.start({ academyId: "a1", user: { userName: "관리자" }, split: "dev" });
    expect(view).toMatchObject({ state: "running", split: "dev", provider: "openai", model: "small-model" });
    await finished;
    const done = runs.status("a1");
    expect(done.state).toBe("done");
    expect(done.done).toBe(dev.length);
    expect(done.modelRouter.total).toBe(dev.length);
    expect(done.modelRouter.results).toBeUndefined();
    expect(done.rules.results).toBeUndefined();
    expect(typeof done.comparison.pass).toBe("boolean");
    expect(done.tokens).toBe(dev.length * 10);
    expect(JSON.stringify(done)).not.toContain(KEY);
    for (const one of dev) expect(JSON.stringify(done)).not.toContain(one.message);
    expect(calls).toHaveLength(dev.length);
    expect(calls[0].settings.apiKey).toBe(KEY);
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({ academyId: "a1", entry: { feature: ROUTING_RUN_FEATURE, success: true, model: "small-model" } });
    expect(usage[0].entry.tokenUsage.totalTokens).toBe(dev.length * 10);
  });

  test("한 번에 하나, 끝난 뒤 잠깐은 다시 못 돌린다", async () => {
    const { runs, tick } = setup();
    const first = await runs.start({ academyId: "a1", split: "dev" });
    await expect(runs.start({ academyId: "a1", split: "dev" })).rejects.toMatchObject({ code: "ALREADY_RUNNING", status: 409 });
    await first.finished;
    await expect(runs.start({ academyId: "a1", split: "dev" })).rejects.toMatchObject({ code: "COOLDOWN", status: 429 });
    // 다른 학원은 따로 센다.
    await (await runs.start({ academyId: "a2", split: "dev" })).finished;
    tick(COOLDOWN_MS);
    await (await runs.start({ academyId: "a1", split: "dev" })).finished;
    expect(runs.status("a1").state).toBe("done");
  });

  test("키·모델이 없거나 분할이 틀리면 시작하지 않는다", async () => {
    const noKey = setup({ loadSettings: async () => ({ provider: "openai", apiKey: "", model: "m" }) });
    await expect(noKey.runs.start({ academyId: "a1", split: "dev" })).rejects.toMatchObject({ code: "API_KEY_NOT_SET" });
    const noModel = setup({ loadSettings: async () => ({ provider: "openai", apiKey: KEY, model: "" }) });
    await expect(noModel.runs.start({ academyId: "a1", split: "dev" })).rejects.toMatchObject({ code: "MODEL_NOT_SET" });
    const { runs } = setup();
    await expect(runs.start({ academyId: "a1", split: "all" })).rejects.toMatchObject({ code: "INVALID_SPLIT" });
    expect(runs.status("a1")).toEqual({ state: "idle" });
  });

  test("모든 호출이 실패하면 규칙으로 돌아간 것으로 세고 까닭 코드만 남긴다", async () => {
    const { runs, usage } = setup({
      makeComplete: () => async () => {
        const err = new Error(`bad key ${KEY}`);
        err.code = "AI_INVALID_API_KEY";
        throw err;
      },
    });
    await (await runs.start({ academyId: "a1", split: "dev" })).finished;
    const done = runs.status("a1");
    expect(done.allFallback).toBe(true);
    expect(done.fallbackReasons).toEqual({ AI_INVALID_API_KEY: dev.length });
    expect(JSON.stringify(done)).not.toContain(KEY);
    expect(usage).toHaveLength(0);
  });

  test("채점 중 오류면 실패로 남기고 바로 다시 돌릴 수 있다", async () => {
    const { runs } = setup({
      loadCases: () => {
        throw new Error("파일 없음");
      },
    });
    await (await runs.start({ academyId: "a1", split: "dev" })).finished;
    expect(runs.status("a1")).toMatchObject({ state: "failed", error: "RUN_FAILED" });
    await expect(runs.start({ academyId: "a1", split: "dev" })).resolves.toBeTruthy();
  });
});
