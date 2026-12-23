/**
 * 학기 강의실·교과목 목록 저장 입력 확인(#2562 #2566 #2606).
 * 엑셀이 준 숫자(101호)는 글자로 바꿔 받고, 그 뒤에도 빈 강의실 이름과 헤더(교과/과목) 없는 교과목은 저장하지 않는다.
 * 빈 목록은 하나씩 지워 비울 수 있어 받는다.
 */
const cellText = (v) => (typeof v === "number" && Number.isFinite(v) ? String(v) : typeof v === "string" ? v.trim() : v);
const blank = (v) => typeof v !== "string" || v === "";

/** 저장할 강의실 목록(글자로 맞춤) */
export const classroomsInput = (classrooms) => (Array.isArray(classrooms) ? classrooms.map(cellText) : classrooms);

/** 저장할 교과목(헤더·칸을 글자로 맞춤) */
export const subjectsInput = ({ label, data }) => ({
  label: Array.isArray(label) ? label.map(cellText) : label,
  data: Array.isArray(data) ? data.map((row) => (Array.isArray(row) ? row.map(cellText) : row)) : data,
});

/** 잘못된 칸 이름 또는 null (classroomsInput을 거친 값) */
export const classroomsInputError = (classrooms) =>
  !Array.isArray(classrooms) || classrooms.some(blank) || new Set(classrooms).size !== classrooms.length ? "classrooms" : null; // 같은 이름 둘도 막는다(#2566)

export const subjectsInputError = ({ label, data }) => {
  if (!Array.isArray(label) || label.length === 0 || label.some(blank)) return "label";
  if (!Array.isArray(data) || data.some((row) => !Array.isArray(row) || row.every(blank))) return "data";
  return null;
};
