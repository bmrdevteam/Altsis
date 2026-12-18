/**
 * 양식 판정이 받는 「보드 보는 사람」. 보드 판정(services/boardAccess.js boardAccess)의 결과 { allowed, role }를
 * 그대로 받는 것이 기본이다. 학기 확인을 통과하지 못한 사람(allowed false)에게는 보드 역할이 없다.
 * 학교 역할 문자열(teacher|student|manager)이나 null도 받는다(학기 확인을 이미 한 호출·단위 시험).
 * @param {{ allowed?: boolean, role?: string|null }|string|null} viewer
 * @returns {{ allowed: boolean, role: string|null }}
 */
export const boardViewer = (viewer) =>
  viewer && typeof viewer === "object"
    ? { allowed: viewer.allowed !== false, role: viewer.role ?? null }
    : { allowed: true, role: viewer ?? null };
