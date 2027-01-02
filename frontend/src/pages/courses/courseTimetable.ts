type TimetableCourse = { _id: string; classTitle: string; classroom?: string; time?: { label: string }[] };

const byTime = (courses: TimetableCourse[] | undefined, valueOf: (course: TimetableCourse) => string): Record<string, string> =>
  Object.fromEntries((courses ?? []).flatMap((course) => (course.time ?? []).map(({ label }) => [label, valueOf(course)])));

/** 시간표 칸(교시)마다 보일 글: 「수업명(강의실)」. 강의실이 없으면 수업명만. */
export const courseLabelByTime = (courses?: TimetableCourse[]) =>
  byTime(courses, ({ classTitle, classroom }) => (classroom ? `${classTitle}(${classroom})` : classTitle));

/** 시간표 칸(교시)마다 누르면 열 수업 */
export const courseIdByTime = (courses?: TimetableCourse[]) => byTime(courses, (course) => course._id);

/** 시간표에 그릴 내 수업: 듣는 수업과 가르치는 수업. 전에는 듣는 수업만 그려 교사의 시간표가 늘 비어 있었다. */
export const timetableCourses = (enrolled: TimetableCourse[], teaching: TimetableCourse[]): TimetableCourse[] => [
  ...teaching.map((course) => ({ ...course, _id: `mentoring/${course._id}` })),
  ...enrolled.map((course) => ({ ...course, _id: `enrolled/${course._id}` })),
];
