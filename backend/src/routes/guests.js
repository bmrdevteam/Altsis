import express from "express";
import * as guests from "../controllers/guests.js";
import { isLoggedIn } from "../middleware/auth.js";
import { guestWriteLimiter, publicSiteLimiter } from "../middleware/publicLimiter.js";

const router = express.Router();

// 로그인 없이 여는 길
router.get("/open/:academyId/:secret", publicSiteLimiter, guests.view);
router.post("/open/:academyId/:secret", guestWriteLimiter, guests.submit);
router.get("/receipt/:academyId/:key", publicSiteLimiter, guests.receipt);
router.put("/receipt/:academyId/:key", guestWriteLimiter, guests.edit);
router.delete("/receipt/:academyId/:key", guestWriteLimiter, guests.cancel);

router.get("/link/:form", isLoggedIn, guests.findLink);
router.put("/link/:form", isLoggedIn, guests.saveLink);
router.delete("/link/:form", isLoggedIn, guests.removeLink);

export { router };
