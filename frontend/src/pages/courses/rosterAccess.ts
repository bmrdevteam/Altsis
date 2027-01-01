/**
 * 수업의 수강생 명단을 읽을 수 있는지. 서버(services/enrollmentAccess.js)와 같은 규칙이다:
 * 담당 교사와 학교 관리자, 그 학기의 교사와 학생. 학부모는 자녀의 수강만 볼 수 있고,
 * 그 학기에 등록하지 않은 사람(role 없음)은 서버가 거절하므로 명단을 묻지 않는다.
 */
export const canReadRoster = (isMentor: boolean, role?: string | null): boolean =>
  isMentor || role === "teacher" || role === "student";
