/**
 * 수업 목록 표의 정원 마감 여부 (새 디자인 스타일 수강/정원 칸).
 */

const toNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

export const isCourseFull = (course: any) => {
  const limit = toNumber(course?.limit);
  return limit > 0 && toNumber(course?.count) >= limit;
};
