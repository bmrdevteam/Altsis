import express from "express";
import rateLimit from "express-rate-limit";
const router = express.Router();
import * as users from "../controllers/users.js";
import { updateMyLocale } from "../controllers/language.js";
import {
  isLoggedIn,
  forceNotLoggedIn,
  isAdmin,
  isOwAdmin,
} from "../middleware/auth.js";
import { loginDevice } from "../middleware/loginDevice.js";
import { sentence } from "../messages/sentences.js";

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15분
  max: 1000, // IP당 최대 1000회 (학교 네트워크 공유 IP 고려)
  message: sentence("loginRateLimited"),
  standardHeaders: true,
  legacyHeaders: false,
});

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100, // 학교 네트워크 공유 IP를 고려하되 로그인보다는 좁게
  message: sentence("requestRateLimited"),
  standardHeaders: true,
  legacyHeaders: false,
});

//=================================
//             User
//=================================

// ____________ Authentication ____________
router.post("/login/local", loginLimiter, forceNotLoggedIn, loginDevice, users.loginLocal);
router.post("/login/google", loginLimiter, forceNotLoggedIn, users.loginGoogle);
router.get("/logout", isLoggedIn, users.logout);

/* 비밀번호 재설정: 메일 요청과 새 비밀번호 저장(로그인 없이) */
router.post("/password-reset", passwordResetLimiter, users.requestPasswordReset);
router.put("/password-reset", passwordResetLimiter, users.confirmPasswordReset);

// ___________ Create _____________
router.post("/", isOwAdmin, users.create);

// ___________ Find _____________
router.get("/", isLoggedIn, users.findUsers);
router.get("/current", isLoggedIn, users.current);
router.get("/:_id", isLoggedIn, users.findUser);
router.get("/:_id/profile", isLoggedIn, users.findProfile);

// ___________ Update (by user) _____________

router.put("/profile", isLoggedIn, users.updateProfile);
router.put("/locale", isLoggedIn, updateMyLocale);

// ___________ Update (by user & admin) _____________

router.put("/:_id/password", isLoggedIn, users.updatePassword);
router.put("/:_id/email", isLoggedIn, users.updateEmail);
router.put("/:_id/tel", isLoggedIn, users.updateTel);
router.put("/:_id/userName", isLoggedIn, users.updateUserName);

// ___________ Update (by admin/owner) _____________

router.put("/active", isOwAdmin, users.updateActive);
router.put("/:_id/auth", isOwAdmin, users.updateAuth);

router.put("/:_id/google", isAdmin, users.connectGoogleAuth);
router.delete("/:_id/google", isAdmin, users.disconnectGoogleAuth);

router.post("/:_id/schools", isAdmin, users.registerSchool);
router.put("/:_id/schools", isAdmin, users.updateSchool);
router.delete("/:_id/schools", isAdmin, users.deregisterSchool);

// ___________ Delete _____________
router.delete("/:_id", isAdmin, users.remove);

export { router };
