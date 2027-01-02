/**
 * 학생 정보 — 출력 양식이 `학교//student//<이름>`으로 읽는 이름·학년·반·담임. DB를 읽거나 쓰지 않는다.
 *
 * 그 학기 등록에 적힌 값이라 학교가 이름을 기록에 따로 적어 두지 않아도 된다. 발급본에는 발급한 날의 값이 남는다.
 */
export const STUDENT_SECTION = "student";

/** 양식에 넣을 수 있는 학생 정보와 Alter가 읽는 이름. 화면 목록은 frontend/src/editor/functions/studentFields.ts */
export const STUDENT_NAMES = Object.freeze({
  name: "학생 이름",
  userId: "학생 ID",
  grade: "학생의 학년",
  group: "학생의 반(그룹)",
  teacher: "담임 이름",
});

/** `학교//student//name` */
export const studentLocation = (schoolId, field) => `${schoolId}//${STUDENT_SECTION}//${field}`;

/** @param {object} reg 학생 등록 */
export const studentInfo = (reg) => ({
  name: reg?.userName || "",
  userId: reg?.userId || "",
  grade: reg?.grade || "",
  group: reg?.group || "",
  teacher: reg?.teacherName || "",
});
