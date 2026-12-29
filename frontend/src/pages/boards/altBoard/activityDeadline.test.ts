import { countDeadlineUrgent, isDeadlineUrgent } from "./activityDeadline";

const HOUR = 60 * 60 * 1000;
const fromNow = (ms: number) => new Date(Date.now() + ms).toISOString();

describe("isDeadlineUrgent", () => {
  it("is true only for a deadline less than 24 hours away", () => {
    expect(isDeadlineUrgent(fromNow(2 * HOUR))).toBe(true);
    expect(isDeadlineUrgent(fromNow(30 * HOUR))).toBe(false);
    expect(isDeadlineUrgent(fromNow(-HOUR))).toBe(false);
  });

  it("is false when there is no deadline", () => {
    expect(isDeadlineUrgent(null)).toBe(false);
    expect(isDeadlineUrgent(undefined)).toBe(false);
  });
});

describe("countDeadlineUrgent", () => {
  it("counts only deadlines within the next 24 hours", () => {
    expect(
      countDeadlineUrgent([
        fromNow(HOUR),
        fromNow(23 * HOUR),
        fromNow(48 * HOUR),
        fromNow(-HOUR),
        null,
        undefined,
      ])
    ).toBe(2);
  });

  it("returns 0 for an empty list", () => {
    expect(countDeadlineUrgent([])).toBe(0);
  });
});
