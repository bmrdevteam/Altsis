import express from "express";
import * as shares from "../controllers/shares.js";
import { isLoggedIn } from "../middleware/auth.js";
import { publicSiteLimiter } from "../middleware/publicLimiter.js";

const router = express.Router();

// 로그인 없이 여는 길
router.get("/open/:academyId/:secret", publicSiteLimiter, shares.view);
router.get("/open/:academyId/:secret/body", publicSiteLimiter, shares.body);
router.get("/open/:academyId/:secret/file", publicSiteLimiter, shares.fileUrl);
router.get("/open/:academyId/:secret/file/:index", publicSiteLimiter, shares.fileUrl);

router.get("/:kind/:id", isLoggedIn, shares.find);
router.put("/:kind/:id", isLoggedIn, shares.save);
router.delete("/:kind/:id", isLoggedIn, shares.remove);

export { router };
