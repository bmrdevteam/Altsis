/**
 * 사용자 본인의 외부 서비스 연결(구글 캘린더) HTTP. 업무 로직은 services/alterGoogleCalendar.js에 있다.
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { logger } from "../log/logger.js";
import {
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

/** @route POST /ai/alter/connections/google/start — 구글 동의 화면 주소를 돌려준다. */
export const startGoogle = async (req, res) => {
  try {
    const { url } = await startGoogleCalendarConnect({ academyId: req.user.academyId, user: req.user });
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
 * 로그인 세션 없이 온다(세션 쿠키가 sameSite strict). 누가 시작했는지는 한 번 쓰는 state로 안다.
 */
export const googleCallback = async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "no-referrer");
  try {
    const result = await finishGoogleCalendarConnect({
      state: req.query?.state,
      code: req.query?.code,
      error: req.query?.error,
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
