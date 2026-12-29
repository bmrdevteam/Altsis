/**
 * /api 아래에서 라우터가 처리하지 못한 요청을 JSON으로 끝낸다.
 *
 * 100건 테스트(V08·V13)에서 깨진 JSON 본문은 400 HTML, 없는 경로나 GET /api/ai/alter는
 * Express 기본 HTML 404가 나왔다. 화면은 JSON의 { code, message }만 읽으므로 형식을 맞춘다.
 */
import { logger } from "../log/logger.js";

/** mongoose가 요청 값 때문에 내는 오류 이름. */
const INPUT_ERROR_NAMES = new Set(["ValidationError", "CastError"]);

/** 라우터가 응답하지 않은 /api 요청. */
export const apiNotFound = (req, res) =>
  res.status(404).json({ code: "NOT_FOUND", message: "요청한 API를 찾을 수 없습니다." });

/** 본문 파서 오류와 처리되지 않은 오류. 내부 메시지는 로그에만 남긴다. */
export const apiErrorJson = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ code: "INVALID_INPUT", message: "요청 본문이 올바른 JSON이 아닙니다." });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ code: "INVALID_INPUT", message: "요청 본문이 너무 큽니다." });
  }
  logger.error(`api unhandled: ${err?.message || err}`);
  // 잘못된 값이 모델 검사(ValidationError)나 형 변환(CastError)에서 걸린 것은 요청 문제다.
  if (INPUT_ERROR_NAMES.has(err?.name)) {
    return res.status(400).json({ code: "INVALID_INPUT", message: "요청 값이 올바르지 않습니다." });
  }
  const status = Number(err?.status || err?.statusCode);
  const safe = Number.isInteger(status) && status >= 400 && status < 500 ? status : 500;
  return res.status(safe).json({
    code: safe === 500 ? "SERVER_ERROR" : "INVALID_INPUT",
    message: safe === 500 ? "서버 오류가 발생했습니다." : "요청을 처리할 수 없습니다.",
  });
};
