import express from "express";
const router = express.Router();
import { publicSiteLimiter } from "../middleware/publicLimiter.js";
import { viewAddress } from "../controllers/postPublicLinks.js";

// 짧은 주소로 여는 홈페이지. 이름이 없으면 학원의 대표 홈페이지
router.get("/:academyId/page/:name?", publicSiteLimiter, viewAddress);

export { router };
