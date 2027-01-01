/**
 * 로그인 없이 여는 홈페이지 주소의 요청 한도. 한 교실이 같은 주소(IP)에서 함께 여는 일이 있어 넉넉히 둔다.
 */
import rateLimit from "express-rate-limit";
import { sentence } from "../messages/sentences.js";

export const publicSiteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  message: sentence("tooManyRequests"),
  standardHeaders: true,
  legacyHeaders: false,
});

/** 계정 없이 내는 응답(services/guest). 설명회장처럼 여러 사람이 같은 주소(IP)로 낼 수 있어 그만큼은 둔다. */
export const guestWriteLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 60,
  message: sentence("tooManyRequests"),
  standardHeaders: true,
  legacyHeaders: false,
});
