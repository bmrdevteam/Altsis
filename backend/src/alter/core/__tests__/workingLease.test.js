import { WORKING_LEASE_MS, WORKING_TOUCH_MS, liveStatus, notLiveWorkingFilter } from "../workingLease.js";

describe("작업 중 lease(core/workingLease)", () => {
  const now = Date.parse("2026-12-12T05:00:00Z");
  test("오래 찍히지 않은 working은 끊긴 턴(error)으로 본다", () => {
    expect(liveStatus({ status: "working", workingAt: new Date(now - 30_000) }, now)).toBe("working");
    expect(liveStatus({ status: "working", workingAt: new Date(now - WORKING_LEASE_MS - 1) }, now)).toBe("error");
    // workingAt이 없는 옛 기록은 updatedAt으로 본다.
    expect(liveStatus({ status: "working", updatedAt: new Date(now - 10 * 60_000) }, now)).toBe("error");
  });

  test("시각을 모르거나 working이 아니면 그대로", () => {
    expect(liveStatus({ status: "working" }, now)).toBe("working");
    expect(liveStatus({ status: "idle", workingAt: new Date(0) }, now)).toBe("idle");
    expect(liveStatus({}, now)).toBe("idle");
  });

  test("삭제 필터는 살아 있는 working만 빼고 고른다", () => {
    const filter = notLiveWorkingFilter(now);
    expect(filter.$or).toHaveLength(3);
    expect(filter.$or[1].workingAt.$lt.getTime()).toBe(now - WORKING_LEASE_MS);
  });

  test("lease는 찍기 두 번을 놓칠 만큼만 길다 (#902)", () => {
    expect(WORKING_LEASE_MS).toBeGreaterThanOrEqual(2 * WORKING_TOUCH_MS + 10_000);
    expect(WORKING_LEASE_MS).toBeLessThanOrEqual(90_000);
  });
});
