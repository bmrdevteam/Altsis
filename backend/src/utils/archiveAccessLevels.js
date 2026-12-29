/**
 * 학교 기록 양식 항목(School.formArchive[])의 권한 값과 그 뜻.
 *
 * 권한 값을 문자열로 직접 비교하던 곳(기록 화면·문서 출력·파일 링크·Alter)이 이 표 하나를 읽게 해,
 * 값이 늘어도 한 곳만 고치면 된다. 교사는 범위(모든 학생/담당 학생)와 쓰기 여부를 따로 본다.
 * 기존 값(viewAndEditStudents·viewAndEditMyStudents)의 뜻은 그대로다.
 */

/** 교사 권한 값 → { scope: "all"(그 학기 학생 전부) | "mine"(담임·부담임 학생), canEdit } */
const TEACHER_ACCESS = Object.freeze({
  viewAndEditStudents: Object.freeze({ scope: "all", canEdit: true }),
  viewAndEditMyStudents: Object.freeze({ scope: "mine", canEdit: true }),
  viewStudents: Object.freeze({ scope: "all", canEdit: false }),
  viewMyStudents: Object.freeze({ scope: "mine", canEdit: false }),
});
const NO_TEACHER_ACCESS = Object.freeze({ scope: "", canEdit: false });

export const ARCHIVE_TEACHER_LEVELS = Object.freeze(["undefined", ...Object.keys(TEACHER_ACCESS)]);
export const ARCHIVE_STUDENT_LEVELS = Object.freeze(["undefined", "view", "viewAndEdit"]);
export const ARCHIVE_PARENT_LEVELS = Object.freeze(["undefined", "view"]);
export const ARCHIVE_MANAGER_LEVELS = Object.freeze(["undefined", "viewAndEdit"]);

/** 항목의 교사 권한: 범위와 쓰기 여부. 권한이 없으면 scope가 "". */
export const archiveTeacherAccess = (item) =>
  (Object.hasOwn(TEACHER_ACCESS, item?.authTeacher ?? "") && TEACHER_ACCESS[item.authTeacher]) || NO_TEACHER_ACCESS;

/** 학생 본인이 자기 기록의 이 항목을 볼 수 있는지. */
export const studentCanViewArchive = (item) => item?.authStudent === "view" || item?.authStudent === "viewAndEdit";

/** 학교 관리자가 이 항목을 보고 고칠 수 있는지(관리자는 보기와 쓰기가 한 권한). */
export const managerCanUseArchive = (item) => item?.authManager === "viewAndEdit";

/** 학부모가 자녀 기록의 이 항목을 볼 수 있는지. 학부모는 보기만 한다. */
export const parentCanViewArchive = (item) => item?.authParent === "view";
