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
