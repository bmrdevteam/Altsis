import express from "express";
import { isOwner } from "../middleware/auth.js";
import * as platform from "../controllers/platform.js";
import * as front from "../controllers/platformFront.js";
import { publicSiteLimiter } from "../middleware/publicLimiter.js";
import { getUsage } from "../controllers/platformUsage.js";
import * as keys from "../controllers/platformKeys.js";
import { getPlatformImageAi, updatePlatformImageAi } from "../controllers/aiImageSetting.js";

const router = express.Router();

//=================================
//   Platform (소유자 기본 설정)
//=================================

router.get("/settings", isOwner, platform.getSettings);
router.get("/usage", isOwner, getUsage);

router.put("/ai", isOwner, platform.updateAi);
router.get("/ai/models", isOwner, platform.listAiModels);
router.get("/ai/image", isOwner, getPlatformImageAi);
router.put("/ai/image", isOwner, updatePlatformImageAi);

router.put("/email-smtp", isOwner, platform.updateEmailSmtp);
router.post("/email-smtp/test", isOwner, platform.testEmailSmtp);

// 외부 서비스 키(「키 관리」)
router.get("/keys", isOwner, keys.find);
router.post("/keys/check", isOwner, keys.check);
router.put("/keys/:service", isOwner, keys.change);
router.put("/keys/:service/date", isOwner, keys.changeDay);

// Altsis 첫 페이지와 도입에 보일 홈페이지. 보기는 로그인 없이
router.get("/front", isOwner, front.find);
router.put("/front/:slot", isOwner, front.change);
router.get("/front/:slot", publicSiteLimiter, front.view);

export { router };
