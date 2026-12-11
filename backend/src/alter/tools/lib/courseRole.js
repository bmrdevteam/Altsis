/** 수업과 나의 관계. "내 수업"을 고르는 도구들이 같은 기준을 쓴다. */

/**
 * 이 수업을 내가 가르치는가. 개설자(user)라도 teachers에 내가 없으면 다른 선생님 수업이다.
 * 개설만 한 관리자에게 7개 수업이 모두 "내 수업"으로 가서, 수업 교체 부탁에 남의 1학년 국어를
 * 내 목요일 3교시라고 답했다(2026-12-11 하루 평가 2차 8번). teachers가 비어 있는 옛 수업은 개설자가 가르친다고 본다.
 */
export const teachesCourse = (row, userId) => {
  const me = String(userId || "");
  if (!me) return false;
  const teachers = Array.isArray(row?.teachers) ? row.teachers : [];
  if (teachers.length) return teachers.some((t) => String(t?._id || "") === me);
  return String(row?.user || "") === me;
};
