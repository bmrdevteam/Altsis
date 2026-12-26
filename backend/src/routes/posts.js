import express from "express";
import rateLimit from "express-rate-limit";
const router = express.Router();
import { isLoggedIn, isAdManager } from "../middleware/auth.js";
import { requirePostBoardSchoolManager } from "../middleware/schoolManagerAuth.js";

import * as posts from "../controllers/posts.js";
import * as postPublicLinks from "../controllers/postPublicLinks.js";
import { sentence } from "../messages/sentences.js";

// 한 교실이 같은 주소(IP)에서 함께 여는 일이 있어 넉넉히 둔다
const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  message: sentence("tooManyRequests"),
  standardHeaders: true,
  legacyHeaders: false,
});

// 게시글 CRUD
router.post("/", isLoggedIn, posts.create);

// 게시물 검색 (CommandPalette용, /:_id? 위에 배치)
router.get("/search", isLoggedIn, posts.search);

// 게시글 첨부파일 업로드/조회 (/:_id? 위에 배치)
router.post("/upload", isLoggedIn, posts.uploadFile);
router.get("/file/view", posts.viewFile);
router.get("/file/signed", isLoggedIn, posts.signPostFile);

// OG 메타데이터 조회 (링크 첨부용)
router.get("/og-meta", isLoggedIn, posts.fetchOgMeta);

// 안 읽은 게시글 수 (/:_id? 위에 배치)
router.get("/unread-count", isLoggedIn, posts.unreadCount);

// 시트·홈페이지로 만든 글의 원본 파일
router.get("/:_id/source", isLoggedIn, posts.findSource);

// 홈페이지 글의 공유 링크. public은 로그인 없이 연다.
router.get("/public/:token", publicLimiter, postPublicLinks.view);
router.get("/:_id/public-link", isLoggedIn, postPublicLinks.find);
router.post("/:_id/public-link", isLoggedIn, postPublicLinks.create);
router.delete("/:_id/public-link", isLoggedIn, postPublicLinks.remove);

router.post("/:_id/duplicate", isLoggedIn, posts.duplicate);
router.get("/:_id?", isLoggedIn, posts.find);
router.put("/:_id", isLoggedIn, posts.update);
router.delete("/:_id", isLoggedIn, posts.remove);

// 게시글 열람 대상 사용자 목록
router.get("/:_id/readers", isLoggedIn, posts.findReaders);

// 게시글 고정 (관리자만)
router.put(
  "/:_id/pin",
  isAdManager,
  requirePostBoardSchoolManager,
  posts.pin
);

export { router };
