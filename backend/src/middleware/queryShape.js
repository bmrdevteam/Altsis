/**
 * 주소 쿼리에 DB 연산자 모양의 키가 있으면 막는다.
 *
 * Express 4의 쿼리 해석(qs)은 `?academyId[$regex]=^a`를 { academyId: { $regex: "^a" } }로 만든다.
 * 이 값이 그대로 Mongo 조건에 들어가면 로그인 없이도 다른 학원을 하나씩 찾아낼 수 있었다(2026-12-21 점검).
 * 화면은 쿼리에 $로 시작하는 키를 쓰지 않으므로, 컨트롤러마다 검사하는 대신 /api 입구에서 한 번 막는다.
 */

const MAX_DEPTH = 8;

/** 값 안 어디든 $로 시작하는 키가 있는가. 너무 깊으면 그것도 이상한 모양으로 본다. */
export function hasOperatorKey(value, depth = 0) {
  if (!value || typeof value !== "object") return false;
  if (depth > MAX_DEPTH) return true;
  for (const key of Object.keys(value)) {
    if (key.startsWith("$")) return true;
    if (hasOperatorKey(value[key], depth + 1)) return true;
  }
  return false;
}

export const rejectOperatorQuery = (req, res, next) => {
  if (!hasOperatorKey(req.query)) return next();
  return res
    .status(400)
    .json({ code: "INVALID_INPUT", message: "요청 주소의 값이 올바르지 않습니다." });
};
