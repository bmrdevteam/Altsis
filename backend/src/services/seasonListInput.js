/**
 * 학기 강의실·교과목 목록 저장 입력 확인(#2562 #2566).
 * 빈 강의실 이름과 헤더(교과/과목) 없는 교과목은 저장하지 않는다. 빈 목록은 하나씩 지워 비울 수 있어 받는다.
 */
const blank = (v) => typeof v !== "string" || v.trim() === "";

/** 잘못된 칸 이름 또는 null */
export const classroomsInputError = (classrooms) =>
  !Array.isArray(classrooms) || classrooms.some(blank) ? "classrooms" : null;

export const subjectsInputError = ({ label, data }) => {
  if (!Array.isArray(label) || label.length === 0 || label.some(blank)) return "label";
  if (!Array.isArray(data) || data.some((row) => !Array.isArray(row) || row.every(blank))) return "data";
  return null;
};
