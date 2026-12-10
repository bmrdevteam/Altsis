import { TMyAiUsage } from "types/dashboard";
import { getUsageMeter, remainingPercent } from "./aiUsageMeter";

const usage = (partial: Partial<TMyAiUsage>): TMyAiUsage => ({
  period: "day",
  usedTokens: 0,
  usedAlts: 0,
  requests: 0,
  limitEnabled: false,
  limitAlts: null,
  remainingAlts: null,
  tokensPerAlt: 10000,
  ...partial,
});

describe("getUsageMeter", () => {
  test("no limit when disabled or missing", () => {
    expect(getUsageMeter(usage({ usedAlts: 1.2, limitEnabled: false }))).toEqual({
      used: 1.2,
      limit: null,
      ratio: null,
      exceeded: false,
      warn: false,
    });
    expect(
      getUsageMeter(usage({ usedAlts: 2, limitEnabled: true, limitAlts: 0 }))
    ).toMatchObject({ limit: null, exceeded: false, warn: false });
  });

  test("warns at 80% of the daily limit", () => {
    const meter = getUsageMeter(
      usage({ usedAlts: 0.8, limitEnabled: true, limitAlts: 1 })
    );
    expect(meter.warn).toBe(true);
    expect(meter.exceeded).toBe(false);
    expect(meter.ratio).toBe(0.8);
  });

  test("marks exceeded at or above the limit", () => {
    expect(
      getUsageMeter(usage({ usedAlts: 1, limitEnabled: true, limitAlts: 1 }))
    ).toMatchObject({ exceeded: true, warn: false, ratio: 1 });
    expect(
      getUsageMeter(usage({ usedAlts: 1.5, limitEnabled: true, limitAlts: 1 }))
    ).toMatchObject({ exceeded: true, ratio: 1 });
  });
});

describe("remainingPercent", () => {
  test("한도가 없으면 null", () => {
    expect(remainingPercent({ used: 3, limit: null })).toBeNull();
    expect(remainingPercent({ used: 3, limit: 0 })).toBeNull();
  });

  test("남은 비율을 0–100 정수로", () => {
    expect(remainingPercent({ used: 0, limit: 100 })).toBe(100);
    expect(remainingPercent({ used: 28, limit: 100 })).toBe(72);
    expect(remainingPercent({ used: 100, limit: 100 })).toBe(0);
    expect(remainingPercent({ used: 130, limit: 100 })).toBe(0);
  });

  test("반올림", () => {
    expect(remainingPercent({ used: 1, limit: 3 })).toBe(67);
    expect(remainingPercent({ used: 2.5, limit: 1000 })).toBe(100);
  });
});
