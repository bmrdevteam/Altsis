import express from "express";
const router = express.Router();
import { isOwAdmin } from "../middleware/auth.js";
import { publicSiteLimiter } from "../middleware/publicLimiter.js";
import { viewAddress } from "../controllers/postPublicLinks.js";
import * as sites from "../controllers/sites.js";

// Public site (no auth) — must be registered before authenticated routes
router.use("/:academyId/public", (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  let rel;
  try {
    rel = decodeURIComponent((req.path || "/").replace(/^\/+/, ""));
  } catch {
    return res.status(404).send("사이트를 찾을 수 없습니다.");
  }
  req.params[0] = rel;
  return sites.servePublic(req, res);
});

// 짧은 주소로 여는 홈페이지. 이름이 없으면 학원의 대표 홈페이지
router.get("/:academyId/page/:name?", publicSiteLimiter, viewAddress);

router.get("/:academyId/meta", isOwAdmin, sites.getMeta);
router.put("/:academyId/published", isOwAdmin, sites.updatePublished);
router.get("/:academyId/files", isOwAdmin, sites.listFiles);
router.post("/:academyId/mkdir", isOwAdmin, sites.mkdir);
router.post("/:academyId/upload", isOwAdmin, sites.uploadFile);
router.get("/:academyId/content", isOwAdmin, sites.getContent);
router.put("/:academyId/content", isOwAdmin, sites.putContent);
router.put("/:academyId/move", isOwAdmin, sites.moveFile);
router.delete("/:academyId/files", isOwAdmin, sites.removeFiles);
router.post("/:academyId/import-zip", isOwAdmin, sites.importZip);

// Preview (auth) — remaining path after /preview
router.use("/:academyId/preview", isOwAdmin, (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  let rel;
  try {
    rel = decodeURIComponent((req.path || "/").replace(/^\/+/, ""));
  } catch {
    return res.status(404).send("사이트를 찾을 수 없습니다.");
  }
  req.params[0] = rel;
  return sites.servePreview(req, res);
});

export { router };
