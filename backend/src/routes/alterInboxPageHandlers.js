/**
 * 요청 한 건 페이지 HTTP(로그인 없음). 주소의 비밀이 곧 권한이다(services/alterInboxPage.js).
 * - GET  /ai/inbox-page/:token  가린 요청 글과 쓰는 법
 * - POST /ai/inbox-page/:token  body { title?, content? | json?, from?, idempotencyKey? } — 초안을 돌려준다
 * 접속 주소마다 1분에 받는 수를 MCP와 같이 센다. 응답은 캐시하지 않고 검색에 걸리지 않게 한다.
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { logger } from "../log/logger.js";
import { readRequestPage, submitRequestPage } from "../services/alterInboxPage.js";
import { MCP_IP_REQUESTS_PER_MINUTE, takeMcpSlot } from "./alterMcpHandler.js";

const PAGE_REQUESTS_PER_MINUTE = 30;

const guard = (req, res) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Robots-Tag", "noindex, nofollow");
  res.set("Referrer-Policy", "no-referrer");
  const ok =
    takeMcpSlot(`inbox-ip:${req.ip || ""}`, Date.now(), MCP_IP_REQUESTS_PER_MINUTE) &&
    takeMcpSlot(`inbox-page:${String(req.params.token || "").slice(-16)}`, Date.now(), PAGE_REQUESTS_PER_MINUTE);
  if (!ok) res.status(429).set("Retry-After", "60").send({ code: "LIMIT_REACHED", message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." });
  return ok;
};

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter inbox page: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/** @route GET /ai/inbox-page/:token */
export const read = async (req, res) => {
  if (!guard(req, res)) return undefined;
  try {
    return res.status(200).send(await readRequestPage(req.params.token));
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/inbox-page/:token */
export const submit = async (req, res) => {
  if (!guard(req, res)) return undefined;
  try {
    const out = await submitRequestPage(req.params.token, req.body || {});
    if (out?.error) return res.status(422).send({ code: "INVALID_INPUT", message: out.error, triesLeft: out.triesLeft ?? null, failed: out.failed === true });
    return res.status(200).send({ summary: out.summary || "초안을 선생님의 Alter 대화에 놓았습니다.", duplicate: out.duplicate === true });
  } catch (err) {
    return sendError(res, err);
  }
};
