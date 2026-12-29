import { recordMcpCall, recordRequest } from "../services/usage/meter.js";

const sizeOf = (value) => parseInt(value || "0", 10) || 0;

/**
 * 답을 다 보낸 뒤 사용량을 센다. 화면의 요청은 로그인한 계정으로, MCP는 토큰을 확인한 곳이 남긴
 * `req.mcpCaller`({ academyId, connection, user, name })로 어느 학원의 것인지 안다.
 * MCP는 화면의 요청 합계(RequestStat)에 섞지 않는다.
 */
export const requestTracker = (req, res, next) => {
  const startTime = Date.now();

  res.on("finish", () => {
    const dataOut = sizeOf(res.get("content-length") || res.locals.bodyBytes);
    if (req.mcpCaller) {
      recordMcpCall({ ...req.mcpCaller, dataOut });
      return;
    }
    if (!req.user?.academyId) return;
    recordRequest({
      academyId: req.user.academyId,
      user: req.user._id,
      userId: req.user.userId || "anonymous",
      ms: Date.now() - startTime,
      dataIn: sizeOf(req.get("content-length")),
      dataOut,
    });
  });

  next();
};
