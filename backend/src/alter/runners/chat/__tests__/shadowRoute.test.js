import { runChatAgent } from "../run.js";
import { runShadowRoute, shadowReason, shadowSummary, startShadowRoute } from "../shadowRoute.js";
import { createMemoryCounter } from "../../../routing/shadowBudget.js";
import { summarizeAudits } from "../../../core/auditRetention.js";

const usage = (n) => ({ promptTokens: n, candidatesTokens: n, thoughtsTokens: 0, totalTokens: n * 2 });

const academy = (shadow) => ({
  aiProvider: "openai",
  aiApiKey: "test-key",
  aiModel: "gpt-4o-mini",
  aiEnabled: true,
  ...(shadow ? { alterRouterShadow: { enabled: true, sampleRate: 1, ...shadow } } : {}),
});

const prepared = (shadow, message = "내일 회의 일정 잡아 줘") => ({
  mode: "chat",
  ctx: { academyId: "a1", academy: academy(shadow), school: { _id: "s1" }, user: { _id: "u1" }, registration: { role: "teacher" }, pageContext: {} },
  input: { message, history: [] },
  provider: { id: "openai", apiKey: "test-key", model: "gpt-4o-mini" },
});

const deps = (extra = {}) => {
  const audits = [];
  const usages = [];
  const calls = [];
  return {
    audits,
    usages,
    calls,
    deps: {
      counter: createMemoryCounter(),
      audit: async (entry) => audits.push(entry),
      usage: async (academyId, entry) => usages.push({ academyId, ...entry }),
      complete: async (req) => {
        calls.push(req);
        return { text: JSON.stringify({ skill: "agent", families: ["schedule"], target: null, dates: [{ text: "내일", kind: "relative" }], steps: [] }), usage: usage(50) };
      },
      random: () => 0,
      ...extra,
    },
  };
};

describe("router shadow run (#871 2차)", () => {
  test("does nothing while the academy has it off", async () => {
    const t = deps();
    expect(await runShadowRoute({ prepared: prepared(null), deps: t.deps })).toEqual({ run: false, reason: "OFF" });
    expect(t.calls).toHaveLength(0);
    expect(t.audits).toHaveLength(0);
  });

  test("skips chip and custom skill turns", async () => {
    const t = deps();
    expect((await runShadowRoute({ prepared: prepared({}), chip: { id: "class-review" }, deps: t.deps })).reason).toBe("FIXED_ROUTE");
    expect((await runShadowRoute({ prepared: prepared({}), customSkill: { id: "x" }, deps: t.deps })).reason).toBe("FIXED_ROUTE");
    expect(t.calls).toHaveLength(0);
  });

  test("records the comparison, latency and tokens in the audit log and usage, never the user's words", async () => {
    const t = deps();
    const out = await runShadowRoute({ prepared: prepared({ model: "gpt-4.1-nano" }), deps: t.deps });
    expect(out.run).toBe(true);
    expect(t.calls).toHaveLength(1);
    expect(t.audits).toHaveLength(1);
    const [entry] = t.audits;
    expect(entry).toMatchObject({ academyId: "a1", userId: "u1", skillId: "model-router", kind: "route", decision: "shadow", costEstimate: 100 });
    expect(entry.compare).toMatch(/^rules=\S+ model=agent/);
    expect(entry.compare).toContain("tokens=100");
    expect(entry.compare).not.toContain("회의");
    expect(t.usages).toEqual([expect.objectContaining({ academyId: "a1", feature: "alter-router-shadow", model: "gpt-4.1-nano", success: true })]);
  });

  test("a failed or malformed call is recorded as a router error and the rules route is untouched", async () => {
    const broken = deps({ complete: async () => ({ text: "모르겠어요", usage: usage(5) }) });
    await runShadowRoute({ prepared: prepared({}), deps: broken.deps });
    expect(broken.audits[0].reasonCode).toBe("ROUTER_SCHEMA");
    expect(broken.usages[0]).toMatchObject({ success: false, errorCode: "SCHEMA" });
    const thrown = deps({ complete: async () => { throw Object.assign(new Error("x"), { code: "AI_RATE_LIMIT" }); } });
    await runShadowRoute({ prepared: prepared({}), deps: thrown.deps });
    expect(thrown.audits[0].reasonCode).toBe("ROUTER_AI_RATE_LIMIT");
  });

  test("stops at the school's daily call cap and the academy's token cap", async () => {
    const t = deps();
    const p = prepared({ perSchoolDaily: 1 });
    expect((await runShadowRoute({ prepared: p, deps: t.deps })).run).toBe(true);
    expect((await runShadowRoute({ prepared: p, deps: t.deps })).reason).toBe("SCHOOL_CAP");
    const tokens = deps();
    const q = prepared({ academyDailyTokens: 100 });
    expect((await runShadowRoute({ prepared: q, deps: tokens.deps })).run).toBe(true);
    expect((await runShadowRoute({ prepared: q, deps: tokens.deps })).reason).toBe("TOKEN_CAP");
  });

  test("startShadowRoute swallows errors", async () => {
    const bad = { counter: { get: async () => { throw new Error("down"); }, incr: async () => 1 }, random: () => 0 };
    await expect(startShadowRoute({ prepared: prepared({}), deps: bad })).resolves.toEqual({ run: false, reason: "FAILED" });
  });

  test("reason and summary", () => {
    expect(shadowReason("TIMEOUT", null)).toBe("ROUTER_TIMEOUT");
    const diff = { compared: true, sameSkill: true, ruleSkill: "agent", modelSkill: "agent", missingFamilies: ["board"], extraFamilies: [] };
    expect(shadowReason(null, diff)).toBe("FAMILY_MISSING");
    expect(shadowReason(null, { ...diff, missingFamilies: [] })).toBe("SAME");
    expect(shadowSummary({ diff, ms: 812.4, tokens: 90 })).toBe("rules=agent model=agent missing=board ms=812 tokens=90");
  });

  test("shadow rows are not skill calls in the audit summary", () => {
    expect(summarizeAudits([{ decision: "execute", skillId: "web_search" }, { decision: "shadow", skillId: "model-router" }]).calls).toBe(1);
  });
});

describe("runChatAgent with the router shadow on", () => {
  const base = {
    academyId: "a1",
    user: { _id: "u1", userId: "teacher1", userName: "김교사" },
    season: { _id: "season1" },
    school: { _id: "school1" },
    registration: { role: "teacher" },
    message: "이번 주 할 일을 확인해 줘",
    generate: async () => ({ text: "이번 주 할 일은 두 가지입니다.", toolCalls: [], usage: usage(1) }),
  };

  test("gives the same answer as with it off and does not wait for the shadow call", async () => {
    const off = await runChatAgent({ ...base, academy: academy(null) });
    let release;
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    const t = deps({ complete: () => pending });
    const started = Date.now();
    const on = await runChatAgent({ ...base, academy: academy({}), shadowDeps: t.deps });
    expect(Date.now() - started).toBeLessThan(2000);
    expect(on.text).toBe(off.text);
    expect(on.toolNames).toEqual(off.toolNames);
    expect(on.draft).toEqual(off.draft);
    // 그림자 호출은 아직 끝나지 않았고 감사 기록도 없다.
    expect(t.audits).toHaveLength(0);
    release({ text: "{}", usage: null });
  });
});
