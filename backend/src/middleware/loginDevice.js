/**
 * 이 브라우저를 알아보는 표시를 쿠키에 둔다(req.loginDevice). 로그인 실패를 셀 때 쓰던 기기인지만 본다(services/loginAttempts.js).
 * 이것으로 로그인되지는 않는다. 표시가 있어도 그 기기에서 로그인에 성공한 계정에만 쓰던 기기가 된다.
 */
import { randomBytes } from "crypto";

const COOKIE = "altsis-device";
const DEVICE = /^[0-9a-f]{32}$/;
const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

export const loginDevice = (req, res, next) => {
  const sent = req.cookies?.[COOKIE];
  req.loginDevice = DEVICE.test(sent) ? sent : randomBytes(16).toString("hex");
  res.cookie(COOKIE, req.loginDevice, { httpOnly: true, sameSite: "strict", secure: req.secure, maxAge: MAX_AGE_MS });
  next();
};
