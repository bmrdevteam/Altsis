/**
 * 사용자 본인의 외부 서비스 연결(구글 캘린더, 구글 드라이브) HTTP.
 * 업무 로직은 services/alterGoogleOAuth.js, alterGoogleCalendar.js, alterGoogleDrive.js에 있다.
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { logger } from "../log/logger.js";
import {
  disconnectGoogleCalendar,
  finishGoogleCalendarConnect,
  getGoogleCalendarStatus,
  startGoogleCalendarConnect,
} from "../services/alterGoogleCalendar.js";
import {
  addGoogleDriveFiles,
  disconnectGoogleDrive,
  getGoogleDriveStatus,
  openGoogleDrivePicker,
  removeGoogleDriveFile,
  startGoogleDriveConnect,
} from "../services/alterGoogleDrive.js";
import { GOOGLE_BROWSER_COOKIES } from "../services/alterGoogleOAuth.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter connection: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/** @route GET /ai/alter/connections */
export const list = async (req, res) => {
  try {
    const who = { academyId: req.user.academyId, user: req.user };
    const [google, googleDrive] = await Promise.all([getGoogleCalendarStatus(who), getGoogleDriveStatus(who)]);
    return res.status(200).send({ google, googleDrive });
  } catch (err) {
    return sendError(res, err);
  }
};

/** 콜백 경로에만 실리는 쿠키. 구글에서 돌아오는 최상위 이동에 실리도록 sameSite lax. */
export const CALLBACK_PATH = "/api/ai/alter/connections/google/callback";
const cookieOptions = (secure) => ({ httpOnly: true, sameSite: "lax", secure, path: CALLBACK_PATH });

const startWith = (start) => async (req, res) => {
  try {
    const { url, cookieName, browserNonce, cookieMaxAgeMs, secureCookie } = await start({
      academyId: req.user.academyId,
      user: req.user,
    });
    res.cookie(cookieName, browserNonce, { ...cookieOptions(secureCookie), maxAge: cookieMaxAgeMs });
    res.set("Cache-Control", "no-store");
    return res.status(200).send({ url });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/connections/google/start — 구글 동의 화면 주소를 돌려주고, 이 브라우저에 일회용 값을 둔다. */
export const startGoogle = startWith(startGoogleCalendarConnect);

/** @route POST /ai/alter/connections/google-drive/start */
export const startGoogleDrive = startWith(startGoogleDriveConnect);

/** 설정 화면으로 돌려보낼 주소. 학원·학교 경로는 프론트의 /settings 리다이렉트가 붙인다. */
const settingsUrl = (result, provider) => {
  const base = String(process.env.URL || "").trim().replace(/\/$/, "");
  const params = new URLSearchParams({ tab: "connections", google: result });
  if (provider === "google_drive") params.set("service", "drive");
  else if (provider === "google_calendar") params.set("service", "calendar");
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
  // 서비스마다 쿠키가 따로라, 캘린더와 드라이브를 함께 연결해도 서로 덮어쓰지 않는다.
  const browserNonces = {};
  for (const [provider, name] of Object.entries(GOOGLE_BROWSER_COOKIES)) {
    browserNonces[provider] = req.cookies?.[name];
  }
  try {
    const result = await finishGoogleCalendarConnect({
      state: req.query?.state,
      code: req.query?.code,
      error: req.query?.error,
      browserNonces,
    });
    // 쓴 서비스의 쿠키만 지운다(다른 탭에서 시작한 연결은 그대로 둔다). 모르는 state면 쿠키는 10분 뒤 사라진다.
    if (result.provider && GOOGLE_BROWSER_COOKIES[result.provider]) {
      res.clearCookie(GOOGLE_BROWSER_COOKIES[result.provider], { path: CALLBACK_PATH });
    }
    return res.redirect(302, settingsUrl(result.ok ? "connected" : result.reason || "failed", result.provider));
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

/** @route DELETE /ai/alter/connections/google-drive */
export const removeGoogleDrive = async (req, res) => {
  try {
    const googleDrive = await disconnectGoogleDrive({ academyId: req.user.academyId, user: req.user });
    return res.status(200).send({ googleDrive });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/connections/google-drive/picker — 파일 고르기 창을 열 값(사용자 본인 토큰). */
export const openDrivePicker = async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const picker = await openGoogleDrivePicker({ academyId: req.user.academyId, user: req.user });
    return res.status(200).send(picker);
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/connections/google-drive/files — body.fileIds: 고르기 창에서 고른 파일 id */
export const addDriveFiles = async (req, res) => {
  try {
    const out = await addGoogleDriveFiles({
      academyId: req.user.academyId,
      user: req.user,
      fileIds: req.body?.fileIds,
    });
    return res.status(200).send(out);
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route DELETE /ai/alter/connections/google-drive/files/:fileId — 목록에서만 뺀다. */
export const removeDriveFile = async (req, res) => {
  try {
    const out = await removeGoogleDriveFile({
      academyId: req.user.academyId,
      user: req.user,
      fileId: req.params.fileId,
    });
    return res.status(200).send(out);
  } catch (err) {
    return sendError(res, err);
  }
};
