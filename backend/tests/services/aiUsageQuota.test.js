import {
  getDayWindowUTC,
  getSchoolDayWindow,
  assertAiUserQuota,
  tokensToAlts,
  altsToTokens,
  TOKENS_PER_ALT,
} from "../../src/services/aiUsageQuota.js";
import { readAiUsageLimits } from "../../src/services/aiUsageLimits.js";
import { AI_ERRORS } from "../../src/services/aiPromptPolicy.js";

describe("aiUsageQuota", () => {
  test("TOKENS_PER_ALT is 10000", () => {
    expect(TOKENS_PER_ALT).toBe(10000);
  });

  test("tokensToAlts and altsToTokens", () => {
    expect(tokensToAlts(10000)).toBe(1);
    expect(tokensToAlts(5000)).toBe(0.5);
    expect(altsToTokens(1)).toBe(10000);
    expect(altsToTokens(0.5)).toBe(5000);
  });

  test("getDayWindowUTC returns UTC day bounds", () => {
    const { from, to } = getDayWindowUTC(
      new Date("2026-08-15T12:00:00.000Z")
    );
    expect(from.toISOString()).toBe("2026-08-15T00:00:00.000Z");
    expect(to.toISOString()).toBe("2026-08-16T00:00:00.000Z");
  });

  test("하루는 학교 시간대의 0시에 시작한다. 정하지 않은 학원은 서울이다", () => {
    const now = new Date("2026-08-15T16:00:00.000Z"); // 서울 16일 01시
    expect(getSchoolDayWindow({}, now)).toEqual({
      from: new Date("2026-08-15T15:00:00.000Z"),
      to: new Date("2026-08-16T15:00:00.000Z"),
    });
    expect(getSchoolDayWindow({ timezone: "America/New_York" }, now).from.toISOString()).toBe("2026-08-15T04:00:00.000Z");
  });

  test("역할별 값을 두기 전의 한도는 모든 역할에 그대로 쓴다", () => {
    const read = (aiUsageLimits) => readAiUsageLimits({ aiUsageLimits });
    expect(read(undefined)).toMatchObject({ enabled: false, dailyUserAlts: 0 });
    expect(read({ enabled: true, dailyUserAlts: 1.55555 }).roles).toEqual({ manager: 1.5556, teacher: 1.5556, student: 1.5556 });
    expect(read({ enabled: true, monthlyUserTokens: 10000 })).toMatchObject({ enabled: true, dailyUserAlts: 1 });
  });

  test("assertAiUserQuota skips when disabled or zero limit", async () => {
    await expect(
      assertAiUserQuota(
        "acad",
        { _id: "507f1f77bcf86cd799439011" },
        { aiUsageLimits: { enabled: false, dailyUserAlts: 1 } }
      )
    ).resolves.toBeUndefined();

    await expect(
      assertAiUserQuota(
        "acad",
        { _id: "507f1f77bcf86cd799439011" },
        {
          plans: {
            ctrl: { enabled: true, tokenLimit: 10, usedTokens: 10 },
          },
        }
      )
    ).rejects.toMatchObject({ code: "ACADEMY_TOKEN_LIMIT", status: 403 });
  });

  test("assertAiUserQuota skips the CTRL monthly limit for an academy's own key", async () => {
    const exhausted = {
      plans: { ctrl: { enabled: true, tokenLimit: 10, usedTokens: 10 } },
    };
    await expect(
      assertAiUserQuota(
        "acad",
        { _id: "507f1f77bcf86cd799439011" },
        { ...exhausted, aiKeySource: "academy" }
      )
    ).resolves.toBeUndefined();
    await expect(
      assertAiUserQuota(
        "acad",
        { _id: "507f1f77bcf86cd799439011" },
        { ...exhausted, aiKeySource: "platform" }
      )
    ).rejects.toMatchObject({ code: "ACADEMY_TOKEN_LIMIT", status: 403 });
  });

  test("assertAiUserQuota blocks the owner key until a monthly limit is set", async () => {
    const user = { _id: "507f1f77bcf86cd799439011" };
    const noLimit = { plans: { ctrl: { enabled: true, tokenLimit: null } } };
    await expect(
      assertAiUserQuota("acad", user, { ...noLimit, aiKeySource: "platform" })
    ).rejects.toMatchObject({ code: "PLATFORM_KEY_LIMIT_REQUIRED", status: 403 });
    await expect(
      assertAiUserQuota("acad", user, { ...noLimit, aiKeySource: "academy" })
    ).resolves.toBeUndefined();
    await expect(
      assertAiUserQuota("acad", user, {
        plans: { ctrl: { enabled: true, tokenLimit: 100, usedTokens: 10 } },
        aiKeySource: "platform",
      })
    ).resolves.toBeUndefined();
  });

  test("USAGE_LIMIT_EXCEEDED error code is defined", () => {
    expect(AI_ERRORS.USAGE_LIMIT_EXCEEDED).toBe("AI_USAGE_LIMIT_EXCEEDED");
  });
});
