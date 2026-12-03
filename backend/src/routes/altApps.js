import express from "express";
import rateLimit from "express-rate-limit";
import { isLoggedIn } from "../middleware/auth.js";
import * as altApps from "../controllers/altApps.js";

const router = express.Router();

const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { message: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요." },
  standardHeaders: true,
  legacyHeaders: false,
});

router.get("/rules", isLoggedIn, altApps.rules);
router.post("/check", isLoggedIn, altApps.checkHtml);
router.get("/public/:token", publicLimiter, altApps.publicDetail);
router.get("/public/:token/records", publicLimiter, altApps.publicRecords);
router.post("/public/:token/records", publicLimiter, altApps.publicCreateRow);
router.post("/public/:token/assets", publicLimiter, ...altApps.publicUpload);
router.get("/public/:token/assets/:assetId/url", publicLimiter, altApps.publicAssetUrl);

router.post("/", isLoggedIn, altApps.create);
router.get("/mine", isLoggedIn, altApps.mine);
router.get("/run/:token/manifest.webmanifest", altApps.runManifest);
router.get("/run/:token/icon.png", altApps.runIcon);
router.get("/run/:token/icon-512.png", (req, res, next) => {
  req.params.size = "512";
  return altApps.runIcon(req, res, next);
});
router.get("/run/:token", isLoggedIn, altApps.runDetail);
router.get("/run/:token/proxy/:provider", isLoggedIn, altApps.proxy);
router.post("/run/:token/proxy/:provider", isLoggedIn, altApps.proxy);
router.post("/run/:token/notify", isLoggedIn, altApps.notify);
router.post("/run/:token/remind", isLoggedIn, altApps.remind);
router.get("/run/:token/push-key", isLoggedIn, altApps.pushKey);
router.post("/run/:token/push", isLoggedIn, altApps.pushSubscribe);
router.get("/short/:code", isLoggedIn, altApps.shortDetail);
router.get("/:formId", isLoggedIn, altApps.detail);
router.put("/:formId", isLoggedIn, altApps.update);
router.post("/:formId/template", isLoggedIn, altApps.applyTemplate);
router.post("/:formId/plan/confirm", isLoggedIn, altApps.confirmPlan);
router.post("/:formId/plan/derive", isLoggedIn, altApps.derivePlan);
router.post("/:formId/plan/understanding", isLoggedIn, altApps.saveUnderstanding);
router.post("/:formId/plan", isLoggedIn, altApps.planTurn);
router.post("/:formId/studio", isLoggedIn, altApps.studio);
router.post("/:formId/publish", isLoggedIn, altApps.publish);
router.get("/:formId/versions", isLoggedIn, altApps.versions);
router.post("/:formId/versions/:revision/restore", isLoggedIn, altApps.restoreVersion);
router.post("/:formId/draft-revisions/:revision/restore", isLoggedIn, altApps.restoreDraft);
router.get("/:formId/submissions", isLoggedIn, altApps.submissions);
router.get("/:formId/members", isLoggedIn, altApps.members);
router.post("/:formId/ask", isLoggedIn, altApps.ask);
router.delete("/:formId", isLoggedIn, altApps.remove);
router.post("/:formId/collections", isLoggedIn, altApps.upsertCollection);
router.delete("/:formId/collections/:name", isLoggedIn, altApps.deleteCollection);
router.get("/:formId/records", isLoggedIn, altApps.records);
router.post("/:formId/records", isLoggedIn, altApps.createRow);
router.patch("/:formId/records/:recordId", isLoggedIn, altApps.updateRow);
router.delete("/:formId/records/:recordId", isLoggedIn, altApps.deleteRow);
router.get("/:formId/assets", isLoggedIn, altApps.assets);
router.post("/:formId/assets", isLoggedIn, ...altApps.upload);
router.get("/:formId/assets/:assetId/url", isLoggedIn, altApps.assetUrl);
router.delete("/:formId/assets/:assetId", isLoggedIn, altApps.deleteAsset);
router.post("/:formId/public-links", isLoggedIn, altApps.createPublicLink);
router.delete("/:formId/public-links/:linkId", isLoggedIn, altApps.deletePublicLink);
router.get("/:formId/export", isLoggedIn, altApps.exportApp);
router.post("/:formId/import", isLoggedIn, altApps.importJson);
router.post("/:formId/import-zip", isLoggedIn, altApps.importZipBody);

export { router };
