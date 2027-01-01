type TimetableCourse = { _id: string; classTitle: string; classroom?: string; time?: { label: string }[] };

const byTime = (courses: TimetableCourse[] | undefined, valueOf: (course: TimetableCourse) => string): Record<string, string> =>
  Object.fromEntries((courses ?? []).flatMap((course) => (course.time ?? []).map(({ label }) => [label, valueOf(course)])));

/** 시간표 칸(교시)마다 보일 글: 「수업명(강의실)」. 강의실이 없으면 수업명만. */
export const courseLabelByTime = (courses?: TimetableCourse[]) =>
  byTime(courses, ({ classTitle, classroom }) => (classroom ? `${classTitle}(${classroom})` : classTitle));

/** 시간표 칸(교시)마다 누르면 열 수업 */
export const courseIdByTime = (courses?: TimetableCourse[]) => byTime(courses, (course) => course._id);
