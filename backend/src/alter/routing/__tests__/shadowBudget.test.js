import { SHADOW_DEFAULTS, createMemoryCounter, recordShadowTokens, reserveShadow, seoulDay, shadowSettings } from "../shadowBudget.js";

const NOW = new Date("2026-12-13T16:00:00Z"); // 한국 시간 12월 14일 01:00
const on = (extra = {}) => shadowSettings({ alterRouterShadow: { enabled: true, sampleRate: 1, ...extra } });
const turn = { mode: "chat", academyId: "a1", schoolId: "s1" };

describe("router shadow budget", () => {
  test("is off unless the academy turns it on, with bounded defaults", () => {
    expect(shadowSettings({})).toEqual({ enabled: false, ...SHADOW_DEFAULTS, model: "" });
    expect(shadowSettings({ alterRouterShadow: { enabled: true, sampleRate: 7, perSchoolDaily: -3 } })).toEqual(
      expect.objectContaining({ enabled: true, sampleRate: 1, perSchoolDaily: SHADOW_DEFAULTS.perSchoolDaily })
    );
  });

  test("skips turns that keep a fixed route or are not chat", async () => {
    const counter = createMemoryCounter();
    const reason = async (extra, settings = on()) => (await reserveShadow({ settings, turn: { ...turn, ...extra }, counter, now: NOW })).reason;
    expect(await reason({}, shadowSettings({}))).toBe("OFF");
    expect(await reason({ mode: "schedule" })).toBe("NOT_CHAT");
    expect(await reason({ chip: { id: "evaluation-draft" } })).toBe("FIXED_ROUTE");
    expect(await reason({ slash: true })).toBe("FIXED_ROUTE");
    expect(await reason({ customSkill: true })).toBe("FIXED_ROUTE");
    expect(await reason({})).toBe("RUN");
  });

  test("samples by rate", async () => {
    const counter = createMemoryCounter();
    const settings = on({ sampleRate: 0.25 });
    const pick = (value) => reserveShadow({ settings, turn, counter, now: NOW, random: () => value });
    expect((await pick(0.2)).run).toBe(true);
    expect((await pick(0.3)).reason).toBe("SAMPLED_OUT");
  });

  test("stops at the per-school daily call cap and starts again the next Seoul day", async () => {
    const counter = createMemoryCounter();
    const settings = on({ perSchoolDaily: 2 });
    const run = (now, schoolId = "s1") => reserveShadow({ settings, turn: { ...turn, schoolId }, counter, now });
    expect((await run(NOW)).run).toBe(true);
    expect((await run(NOW)).run).toBe(true);
    expect((await run(NOW)).reason).toBe("SCHOOL_CAP");
    expect((await run(NOW, "s2")).run).toBe(true);
    expect((await run(new Date("2026-12-14T16:00:00Z"))).run).toBe(true);
    expect(seoulDay(NOW)).toBe("2026-12-14");
  });

  test("stops for the whole academy once the day's token cap is spent", async () => {
    const counter = createMemoryCounter();
    const settings = on({ academyDailyTokens: 1000 });
    const first = await reserveShadow({ settings, turn, counter, now: NOW });
    expect(await recordShadowTokens({ counter, keys: first.keys, usage: { totalTokens: 1200 } })).toBe(1200);
    expect((await reserveShadow({ settings, turn: { ...turn, schoolId: "s2" }, counter, now: NOW })).reason).toBe("TOKEN_CAP");
    expect(await recordShadowTokens({ counter, keys: first.keys, usage: null })).toBe(0);
  });
});
