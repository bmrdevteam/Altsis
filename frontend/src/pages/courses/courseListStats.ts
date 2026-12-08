/**
 * Numbers for the summary cards above the course list (new design style).
 */

export type CourseListStats = {
  courseCount: number;
  enrolled: number;
  capacity: number;
  fullCount: number;
  firstFullTitle?: string;
  /** Days until the season ends; undefined when the season has no end date. */
  daysToSeasonEnd?: number;
};

const toNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

export const isCourseFull = (course: any) => {
  const limit = toNumber(course?.limit);
  return limit > 0 && toNumber(course?.count) >= limit;
};

export const buildCourseListStats = (
  courses: any[],
  seasonEnd?: string,
  now: Date = new Date(),
): CourseListStats => {
  const list = Array.isArray(courses) ? courses : [];
  const full = list.filter(isCourseFull);

  let daysToSeasonEnd: number | undefined;
  if (seasonEnd && /^\d{4}-\d{2}-\d{2}/.test(seasonEnd)) {
    const [y, m, d] = seasonEnd.slice(0, 10).split("-").map(Number);
    const end = new Date(y, m - 1, d);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    daysToSeasonEnd = Math.round((end.getTime() - today.getTime()) / 86400000);
  }

  return {
    courseCount: list.length,
    enrolled: list.reduce((sum, c) => sum + toNumber(c?.count), 0),
    capacity: list.reduce((sum, c) => sum + toNumber(c?.limit), 0),
    fullCount: full.length,
    firstFullTitle: full[0]?.classTitle,
    daysToSeasonEnd,
  };
};

/** First subject (교과) of a course, used for the subject chips. */
export const courseMainSubject = (course: any): string =>
  (Array.isArray(course?.subject) && course.subject[0]) || "기타";

export const countBySubject = (courses: any[]) => {
  const counts = new Map<string, number>();
  (Array.isArray(courses) ? courses : []).forEach((course) => {
    const key = courseMainSubject(course);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return Array.from(counts, ([subject, count]) => ({ subject, count }));
};
