/**
 * 사용자 본인의 외부 서비스 연결(구글 캘린더) HTTP. 업무 로직은 services/alterGoogleCalendar.js에 있다.
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { logger } from "../log/logger.js";
import {
  GOOGLE_BROWSER_COOKIE,
  disconnectGoogleCalendar,
  finishGoogleCalendarConnect,
  getGoogleCalendarStatus,
  startGoogleCalendarConnect,
} from "../services/alterGoogleCalendar.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter connection: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/** @route GET /ai/alter/connections */
export const list = async (req, res) => {
  try {
    const google = await getGoogleCalendarStatus({ academyId: req.user.academyId, user: req.user });
    return res.status(200).send({ google });
  } catch (err) {
    return sendError(res, err);
  }
};

/** 콜백 경로에만 실리는 쿠키. 구글에서 돌아오는 최상위 이동에 실리도록 sameSite lax. */
export const CALLBACK_PATH = "/api/ai/alter/connections/google/callback";
const cookieOptions = (secure) => ({ httpOnly: true, sameSite: "lax", secure, path: CALLBACK_PATH });

/** @route POST /ai/alter/connections/google/start — 구글 동의 화면 주소를 돌려주고, 이 브라우저에 일회용 값을 둔다. */
export const startGoogle = async (req, res) => {
  try {
    const { url, browserNonce, cookieMaxAgeMs, secureCookie } = await startGoogleCalendarConnect({
      academyId: req.user.academyId,
      user: req.user,
    });
    res.cookie(GOOGLE_BROWSER_COOKIE, browserNonce, { ...cookieOptions(secureCookie), maxAge: cookieMaxAgeMs });
    res.set("Cache-Control", "no-store");
    return res.status(200).send({ url });
  } catch (err) {
    return sendError(res, err);
  }
};

/** 설정 화면으로 돌려보낼 주소. 학원·학교 경로는 프론트의 /settings 리다이렉트가 붙인다. */
const settingsUrl = (result) => {
  const base = String(process.env.URL || "").trim().replace(/\/$/, "");
  const params = new URLSearchParams({ tab: "connections", google: result });
  return `${base}/settings?${params.toString()}`;
};

/**
 * @route GET /ai/alter/connections/google/callback
 * 로그인 세션 없이 온다(세션 쿠키가 sameSite strict). 누가 시작했는지는 한 번 쓰는 state와,
 * 시작한 브라우저에 둔 쿠키 값이 함께 맞아야 안다.
 */
export const googleCallback = async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "no-referrer");
  const browserNonce = req.cookies?.[GOOGLE_BROWSER_COOKIE];
  res.clearCookie(GOOGLE_BROWSER_COOKIE, { path: CALLBACK_PATH });
  try {
    const result = await finishGoogleCalendarConnect({
      state: req.query?.state,
      code: req.query?.code,
      error: req.query?.error,
      browserNonce,
    });
    return res.redirect(302, settingsUrl(result.ok ? "connected" : result.reason || "failed"));
  } catch (err) {
    logger.error(`alter google callback: ${err?.message}`);
    return res.redirect(302, settingsUrl("failed"));
  }
};

/** @route DELETE /ai/alter/connections/google */
export const removeGoogle = async (req, res) => {
  try {
    const google = await disconnectGoogleCalendar({ academyId: req.user.academyId, user: req.user });
    return res.status(200).send({ google });
  } catch (err) {
    return sendError(res, err);
  }
};
