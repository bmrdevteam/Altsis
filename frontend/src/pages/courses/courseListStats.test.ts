import { isCourseFull } from "./courseListStats";

describe("isCourseFull", () => {
  it("is full when enrolment reaches the limit", () => {
    expect(isCourseFull({ count: 24, limit: 24 })).toBe(true);
    expect(isCourseFull({ count: "12", limit: "24" })).toBe(false);
  });

  it("treats no limit as never full", () => {
    expect(isCourseFull({ count: 3, limit: 0 })).toBe(false);
  });
});
