/** 양식 세트의 기록 양식·평가 항목을 짧게 적는 도구(초등, 중학교, 대학교, 미국 초·중학교가 함께 쓴다). */
export const input = (label) => ({ label, type: "input" });
export const number = (label, extra = {}) => ({ label, type: "input-number", ...extra });
export const select = (label, options) => ({ label, type: "select", options: [...options] });

/**
 * 기록 양식. 적용한 날 바로 쓸 수 있게 관리자와 담임(자기 학생)에게 쓰기를 연다. 학생에게는 고른 것만 보이고 보호자에게는 닫혀 있다.
 * 관리자까지 닫아 두면 권한을 하나씩 켤 때까지 아무도 기록을 보지 못한다(가상 학교에서 확인).
 */
export const record = (label, dataType, fields, authStudent = "undefined") => ({
  label,
  dataType,
  fields,
  authTeacher: "viewAndEditMyStudents",
  authStudent,
  authParent: "undefined",
  authManager: "viewAndEdit",
});
/** 관리자만 보고 쓰는 기록 양식(학교폭력 조치처럼 민감한 것) */
export const managerRecord = (...args) => ({ ...record(...args), authTeacher: "undefined" });

/** 교사가 적고 학생이 보는 평가 항목 */
export const OPEN = "editByTeacherAndStudentCanView";
/** 교사만 보는 평가 항목 */
export const CLOSED = "editByTeacher";
export const evaluation = (label, type, { combineBy = "term", authOption = OPEN, options } = {}) => ({ label, type, ...(options ? { options: [...options] } : {}), combineBy, authOption });
