const countDocumentsMock = jest.fn();

jest.mock("../../src/models/index.js", () => ({
  User: jest.fn(),
}));

import { User } from "../../src/models/index.js";
import {
  ACADEMY_TOKEN_LIMIT,
  ACTIVE_USER_LIMIT,
  PLAN_CTRL_REQUIRED,
  PLAN_SHIFT_REQUIRED,
  STORAGE_LIMIT,
} from "../../src/messages/index.js";
import {
  ACTIVE_SEAT_FILTER,
  assertAltSeats,
  assertCtrlTokens,
  assertShiftEnabled,
  assertShiftStorage,
  countActiveSeats,
  normalizePlans,
  parsePlanPatch,
  priceOf,
  rollCtrlUsedTokens,
  SEAT_UNIT_PRICE,
  STORAGE_UNIT_BYTES,
  STORAGE_UNIT_PRICE,
  TOKEN_UNIT,
  TOKEN_UNIT_PRICE,
  suggestedLimits,
} from "../../src/services/entitlement.js";

beforeEach(() => {
  User.mockImplementation(() => ({
    countDocuments: (...args) => countDocumentsMock(...args),
  }));
});

describe("entitlement", () => {
  test("normalizePlans infers modules from feature flags when plans missing", () => {
    const inferred = normalizePlans({
      boardEnabled: true,
      chatEnabled: false,
      sitePublishEnabled: false,
      aiEnabled: true,
    });
    expect(inferred.alt.enabled).toBe(true);
    expect(inferred.shift.enabled).toBe(true);
    expect(inferred.ctrl.enabled).toBe(true);
    expect(inferred.alt.seasonSeatLimit).toBeNull();
  });

  test("예전에 「공개 웹사이트」만 켠 학원도 plans가 없으면 SHIFT가 켜진 것으로 본다", () => {
    expect(normalizePlans({ boardEnabled: false, sitePublishEnabled: true }).shift.enabled).toBe(true);
  });

  test("rollCtrlUsedTokens zeros usage when the Seoul month changes", () => {
    const kept = rollCtrlUsedTokens(
      { usedTokens: 50, usageMonth: "2026-08" },
      new Date("2026-08-14T15:00:00.000Z")
    );
    expect(kept.usedTokens).toBe(50);
    expect(kept.usageMonth).toBe("2026-08");
    const rolled = rollCtrlUsedTokens(
      { usedTokens: 50, usageMonth: "2026-07" },
      new Date("2026-08-14T15:00:00.000Z")
    );
    expect(rolled.usedTokens).toBe(0);
    expect(rolled.usageMonth).toBe("2026-08");
  });

  test("normalizePlans uses explicit plans over flags", () => {
    const n = normalizePlans({
      aiEnabled: true,
      boardEnabled: true,
      plans: {
        alt: { enabled: true, seasonSeatLimit: 100 },
        shift: { enabled: false, storageLimitBytes: null, usedBytes: 0 },
        ctrl: { enabled: false, tokenLimit: null, usedTokens: 0 },
      },
    });
    expect(n.shift.enabled).toBe(false);
    expect(n.ctrl.enabled).toBe(false);
    expect(n.alt.seasonSeatLimit).toBe(100);
  });

  test("normalizePlans fills default unit prices", () => {
    const n = normalizePlans({
      plans: {
        alt: { enabled: true, seasonSeatLimit: 101 },
        shift: { enabled: true, storageLimitBytes: 1 },
        ctrl: { enabled: true, tokenLimit: 1, usedTokens: 0 },
      },
    });
    expect(n.alt.unitPrice).toBe(SEAT_UNIT_PRICE);
    expect(n.shift.unitPrice).toBe(STORAGE_UNIT_PRICE);
    expect(n.ctrl.unitPrice).toBe(TOKEN_UNIT_PRICE);
    expect(n.alt.seasonSeatLimit).toBe(101);
  });

  test("priceOf charges by unit and custom unitPrice", () => {
    const price = priceOf({
      alt: { enabled: true, seasonSeatLimit: 200 },
      shift: { enabled: true, storageLimitBytes: STORAGE_UNIT_BYTES * 2 },
      ctrl: { enabled: true, tokenLimit: TOKEN_UNIT },
    });
    expect(price.alt).toBe(2 * SEAT_UNIT_PRICE);
    expect(price.shift).toBe(2 * STORAGE_UNIT_PRICE);
    expect(price.ctrl).toBe(TOKEN_UNIT_PRICE);

    expect(
      priceOf({
        alt: { enabled: true, seasonSeatLimit: 101, unitPrice: 1000 },
        shift: { enabled: true, storageLimitBytes: 1, unitPrice: 500 },
        ctrl: { enabled: true, tokenLimit: 1, unitPrice: 2000 },
      })
    ).toEqual({ alt: 2000, shift: 500, ctrl: 2000 });
  });

  test("priceOf is zero when module off or limit null", () => {
    expect(
      priceOf({
        alt: { enabled: false, seasonSeatLimit: 100 },
        shift: { enabled: true, storageLimitBytes: null },
        ctrl: { enabled: true, tokenLimit: null },
      })
    ).toEqual({ alt: 0, shift: 0, ctrl: 0 });
  });

  test("parsePlanPatch keeps ones-place limits and unit prices", () => {
    const patch = parsePlanPatch({
      alt: { seasonSeatLimit: 101, unitPrice: 25000 },
      shift: { storageLimitBytes: 1, unitPrice: 8000 },
      ctrl: { tokenLimit: 1, unitPrice: 0, resetUsage: true },
    });
    expect(patch.alt.seasonSeatLimit).toBe(101);
    expect(patch.alt.unitPrice).toBe(25000);
    expect(patch.shift.storageLimitBytes).toBe(1);
    expect(patch.shift.unitPrice).toBe(8000);
    expect(patch.ctrl.tokenLimit).toBe(1);
    expect(patch.ctrl.unitPrice).toBe(0);
    expect(patch.ctrl.resetUsage).toBe(true);
  });

  test("suggestedLimits rounds usage up", () => {
    const s = suggestedLimits({ seats: 101, bytes: 1, tokens: 1 });
    expect(s.seasonSeatLimit).toBe(200);
    expect(s.storageLimitBytes).toBe(STORAGE_UNIT_BYTES);
    expect(s.tokenLimit).toBe(TOKEN_UNIT);
  });

  test("assertShiftEnabled and storage", () => {
    expect(() =>
      assertShiftEnabled({
        plans: { shift: { enabled: false } },
      })
    ).toThrow(PLAN_SHIFT_REQUIRED);

    expect(() =>
      assertShiftStorage(
        {
          plans: {
            shift: {
              enabled: true,
              storageLimitBytes: 100,
              usedBytes: 90,
            },
          },
        },
        { addBytes: 20 }
      )
    ).toThrow(STORAGE_LIMIT);

    expect(() =>
      assertShiftStorage(
        {
          plans: {
            shift: { enabled: true, storageLimitBytes: null, usedBytes: 999 },
          },
        },
        { addBytes: 20 }
      )
    ).not.toThrow();
  });

  test("assertCtrlTokens", () => {
    expect(() => assertCtrlTokens({ plans: { ctrl: { enabled: false } } })).toThrow(
      PLAN_CTRL_REQUIRED
    );
    expect(() =>
      assertCtrlTokens({
        plans: { ctrl: { enabled: true, tokenLimit: 10, usedTokens: 10 } },
      })
    ).toThrow(ACADEMY_TOKEN_LIMIT);
    expect(() =>
      assertCtrlTokens({
        plans: { ctrl: { enabled: true, tokenLimit: 10, usedTokens: 9 } },
      })
    ).not.toThrow();
    expect(() =>
      assertCtrlTokens(
        {
          plans: { ctrl: { enabled: true, tokenLimit: 10, usedTokens: 8 } },
        },
        { addTokens: 3 }
      )
    ).toThrow(ACADEMY_TOKEN_LIMIT);
  });

  test("assertAltSeats skips when limit is null, module off, or nothing added", async () => {
    await expect(
      assertAltSeats("acad", { plans: { alt: { enabled: true, seasonSeatLimit: null } } }, {
        addCount: 1,
      })
    ).resolves.toBeUndefined();
    await expect(
      assertAltSeats(
        "acad",
        { plans: { alt: { enabled: false, seasonSeatLimit: 100 } } },
        { addCount: 1 }
      )
    ).resolves.toBeUndefined();
    await expect(
      assertAltSeats(
        "acad",
        { plans: { alt: { enabled: true, seasonSeatLimit: 1 } } },
        { addCount: 0 }
      )
    ).resolves.toBeUndefined();
    expect(countDocumentsMock).not.toHaveBeenCalled();
  });

  test("countActiveSeats counts active non-owner accounts", async () => {
    countDocumentsMock.mockResolvedValue(42);
    await expect(countActiveSeats("acad")).resolves.toBe(42);
    expect(User).toHaveBeenCalledWith("acad");
    expect(countDocumentsMock).toHaveBeenCalledWith(ACTIVE_SEAT_FILTER);
    expect(ACTIVE_SEAT_FILTER).toEqual({
      isActive: { $ne: false },
      auth: { $ne: "owner" },
    });
  });

  test("assertAltSeats allows reaching the limit exactly", async () => {
    countDocumentsMock.mockResolvedValue(98);
    await expect(
      assertAltSeats(
        "acad",
        { plans: { alt: { enabled: true, seasonSeatLimit: 100 } } },
        { addCount: 2 }
      )
    ).resolves.toBeUndefined();
  });

  test("assertAltSeats rejects when active users would exceed the limit", async () => {
    countDocumentsMock.mockResolvedValue(100);
    await expect(
      assertAltSeats(
        "acad",
        { plans: { alt: { enabled: true, seasonSeatLimit: 100 } } },
        { addCount: 1 }
      )
    ).rejects.toMatchObject({ code: ACTIVE_USER_LIMIT, status: 403 });
  });

  test("error codes are stable", () => {
    expect(ACTIVE_USER_LIMIT).toBe("ACTIVE_USER_LIMIT");
    expect(STORAGE_LIMIT).toBe("STORAGE_LIMIT");
  });
});
