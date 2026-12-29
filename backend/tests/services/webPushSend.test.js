import {
  PUSH_OPTIONS,
  runWithConcurrency,
  unreadChatFilters,
} from "../../src/services/webPushSend.js";

describe("webPushSend", () => {
  it("asks the push service to deliver right away", () => {
    expect(PUSH_OPTIONS.urgency).toBe("high");
    expect(PUSH_OPTIONS.TTL).toBeGreaterThan(0);
  });

  it("runs every item with at most `limit` at once", async () => {
    let running = 0;
    let peak = 0;
    const done = [];
    await runWithConcurrency([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      done.push(n);
      running -= 1;
    });
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(peak).toBeLessThanOrEqual(3);
  });

  it("handles an empty list and Map entries", async () => {
    await runWithConcurrency([], 4, async () => {
      throw new Error("should not run");
    });
    const seen = [];
    await runWithConcurrency(new Map([["a", 1]]), 4, async ([k, v]) => {
      seen.push(`${k}${v}`);
    });
    expect(seen).toEqual(["a1"]);
  });

  it("builds one unread filter per room and skips archived rooms", () => {
    const read = new Date("2026-12-01T00:00:00Z");
    const filters = unreadChatFilters(
      [
        { _id: "r1", participants: [{ user: "u1", lastReadAt: read }] },
        { _id: "r2", participants: [{ user: "u1" }] },
        { _id: "r3", participants: [{ user: "u1", isArchived: true }] },
      ],
      "u1"
    );
    expect(filters).toEqual([
      { room: "r1", createdAt: { $gt: read } },
      { room: "r2" },
    ]);
  });
});
