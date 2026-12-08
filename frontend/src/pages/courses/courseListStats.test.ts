import {
  buildCourseListStats,
  countBySubject,
  isCourseFull,
} from "./courseListStats";

const courses = [
  {
    classTitle: "생활 속 과학 실험",
    subject: ["과학", "과학"],
    count: 7,
    limit: 24,
  },
  {
    classTitle: "합창과 리듬",
    subject: ["예술", "음악"],
    count: 24,
    limit: 24,
  },
  {
    classTitle: "2학년 국어",
    subject: ["국어", "국어"],
    count: "12",
    limit: "24",
  },
  { classTitle: "자율", subject: [], count: 3, limit: 0 },
];

describe("buildCourseListStats", () => {
  it("adds up enrolment, capacity and full courses", () => {
    const stats = buildCourseListStats(courses);
    expect(stats.courseCount).toBe(4);
    expect(stats.enrolled).toBe(46);
    expect(stats.capacity).toBe(72);
    expect(stats.fullCount).toBe(1);
    expect(stats.firstFullTitle).toBe("합창과 리듬");
    expect(stats.daysToSeasonEnd).toBeUndefined();
  });

  it("counts days to the season end", () => {
    const now = new Date(2026, 11, 8, 15);
    expect(buildCourseListStats([], "2026-12-13", now).daysToSeasonEnd).toBe(5);
    expect(buildCourseListStats([], "", now).daysToSeasonEnd).toBeUndefined();
  });

  it("treats no limit as never full", () => {
    expect(isCourseFull({ count: 3, limit: 0 })).toBe(false);
  });
});

describe("countBySubject", () => {
  it("groups by the first subject", () => {
    expect(countBySubject(courses)).toEqual([
      { subject: "과학", count: 1 },
      { subject: "예술", count: 1 },
      { subject: "국어", count: 1 },
      { subject: "기타", count: 1 },
    ]);
  });
});
