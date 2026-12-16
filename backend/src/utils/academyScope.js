/**
 * 아카데미 경계 확인을 한 곳에 모은다.
 *
 * Altsis는 아카데미마다 DB가 따로다. 소유자(owner)만 다른 아카데미를 다룰 수 있고,
 * 관리자·매니저·일반 사용자는 자기 아카데미 안에서만 움직인다. 예전에는 이 규칙을
 * 컨트롤러마다 따로 적어서, 빠진 곳(사용자 목록·조회, 아카데미 조회, AI 켜기)으로
 * 관리자가 다른 아카데미 데이터를 읽거나 바꿀 수 있었다.
 */
import {
  FIELD_INVALID,
  LOGIN_REQUIRED,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";

/** 이 사용자가 academyId 아카데미의 데이터에 손댈 수 있는 범위 안인지. 역할 확인은 따로 한다. */
export const isWithinAcademyScope = (user, academyId) => {
  if (!user || typeof academyId !== "string" || academyId.length === 0) {
    return false;
  }
  if (user.auth === "owner") return true;
  return user.academyId === academyId;
};

/** 아카데미 설정(AI, 메일, 백업, 사이트 등)을 바꿀 수 있는지: 소유자, 또는 그 아카데미의 관리자. */
export const canManageAcademy = (user, academyId) => {
  if (!isWithinAcademyScope(user, academyId)) return false;
  return user.auth === "owner" || user.auth === "admin";
};

/**
 * 요청이 읽고 쓸 아카데미를 정한다. 쿼리나 본문의 academyId를 받는 API가 쓴다.
 *
 * - 값이 없으면 로그인한 사용자의 아카데미
 * - 자기 아카데미와 같으면 그대로
 * - 다른 아카데미는 소유자만, 그리고 DB 연결이 있을 때만
 *
 * @param {Object} user req.user
 * @param {unknown} requested 요청이 보낸 academyId (없으면 undefined)
 * @param {{ hasAcademyDb: (academyId: string) => boolean }} deps
 * @returns {{ academyId: string } | { status: number, message: string }}
 */
export const resolveTargetAcademy = (user, requested, { hasAcademyDb }) => {
  const own = user?.academyId;
  if (requested === undefined) return { academyId: own };
  if (typeof requested !== "string" || requested.length === 0) {
    return { status: 400, message: FIELD_INVALID("academyId") };
  }
  if (requested === own) return { academyId: own };
  if (user?.auth !== "owner") {
    return { status: 403, message: PERMISSION_DENIED };
  }
  if (!hasAcademyDb(requested)) {
    return { status: 404, message: __NOT_FOUND("academy") };
  }
  return { academyId: requested };
};

/**
 * router.param("academyId", ...)에 다는 확인. 경로에 :academyId가 있는 모든 API가
 * 역할 미들웨어보다 먼저 이 확인을 거친다. 새 경로를 더해도 빠지지 않는다.
 */
export const requireAcademyParamScope = (req, res, next, academyId) => {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    return res
      .status(401)
      .send({ code: "UNAUTHENTICATED", message: LOGIN_REQUIRED });
  }
  if (!isWithinAcademyScope(req.user, academyId)) {
    return res.status(403).send({ message: PERMISSION_DENIED });
  }
  return next();
};
