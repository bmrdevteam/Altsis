import express from "express";
import { isOwner } from "../middleware/auth.js";
import * as platform from "../controllers/platform.js";
import { getPlatformImageAi, updatePlatformImageAi } from "../controllers/aiImageSetting.js";

const router = express.Router();

//=================================
//   Platform (소유자 기본 설정)
//=================================

router.get("/settings", isOwner, platform.getSettings);

router.put("/ai", isOwner, platform.updateAi);
router.get("/ai/models", isOwner, platform.listAiModels);
router.get("/ai/image", isOwner, getPlatformImageAi);
router.put("/ai/image", isOwner, updatePlatformImageAi);

router.put("/email-smtp", isOwner, platform.updateEmailSmtp);
router.post("/email-smtp/test", isOwner, platform.testEmailSmtp);

export { router };
