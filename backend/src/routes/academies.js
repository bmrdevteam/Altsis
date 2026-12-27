import express from "express";
const router = express.Router();
import { isOwner, isOwAdmin, isOwAdManager } from "../middleware/auth.js";
import * as academies from "../controllers/academies.js";
import * as aiUsageLimits from "../controllers/academyAiUsageLimits.js";
import * as aiImageSetting from "../controllers/aiImageSetting.js";
import { getAiModelUsage } from "../controllers/academyAiModelUsage.js";
import { updateLegacyDocumentViewer } from "../controllers/academyDocumentViewer.js";
import { updateDriveEnabled } from "../controllers/academyDrive.js";
import { updateAcademyLanguage } from "../controllers/language.js";
import * as academyBackup from "../controllers/academyBackup.js";
import * as academyFileBackup from "../controllers/academyFileBackup.js";
import { getAiCost } from "../controllers/academyAiCost.js";
import { requireAcademyParamScope } from "../utils/academyScope.js";
import * as users from "../controllers/users.js";
import * as schools from "../controllers/schools.js";
import * as seasons from "../controllers/seasons.js";
import * as registrations from "../controllers/registrations.js";
import * as alterMcpServers from "./alterMcpServerHandlers.js";

//=================================
//             Academy
//=================================

/* 경로에 :academyId가 있으면 역할 확인보다 먼저 아카데미 경계를 본다.
   소유자가 아니면 자기 아카데미만 (utils/academyScope.js). */
router.param("academyId", requireAcademyParamScope);

router.post("/", isOwner, academies.create);
router.get("/", academies.find);

router.put("/:academyId/activate", isOwner, academies.activate);
router.put("/:academyId/inactivate", isOwner, academies.inactivate);

router.put("/:academyId/email", isOwner, academies.updateEmail);
router.put("/:academyId/tel", isOwner, academies.updateTel);
router.put("/:academyId/chat", isOwner, academies.updateChatEnabled);
router.put("/:academyId/board", isOwner, academies.updateBoardEnabled);
router.put(
  "/:academyId/site-publish-enabled",
  isOwner,
  academies.updateSitePublishEnabled
);
router.put(
  "/:academyId/legacy-document-viewer",
  isOwner,
  updateLegacyDocumentViewer
);
router.put("/:academyId/drive", isOwner, updateDriveEnabled);
router.put("/:academyId/language", isOwner, updateAcademyLanguage);
router.put(
  "/:academyId/email-notify",
  isOwner,
  academies.updateEmailNotifyEnabled
);
router.get(
  "/:academyId/email-smtp",
  isOwAdmin,
  academies.getEmailSmtp
);
router.put(
  "/:academyId/email-smtp",
  isOwAdmin,
  academies.updateEmailSmtp
);
router.put(
  "/:academyId/email-smtp/source",
  isOwAdmin,
  academies.updateEmailSmtpSource
);
router.put(
  "/:academyId/email-notify-types",
  isOwAdmin,
  academies.updateEmailNotifyTypes
);
router.post(
  "/:academyId/email-smtp/test",
  isOwAdmin,
  academies.testEmailSmtp
);

/* AI settings */
router.put("/:academyId/ai", isOwAdmin, academies.updateAiEnabled);
router.put("/:academyId/ai/apikey", isOwAdmin, academies.updateAiApiKey);
router.get("/:academyId/ai/apikey", isOwAdmin, academies.checkAiApiKey);
router.put("/:academyId/ai/source", isOwAdmin, academies.updateAiKeySource);
router.put("/:academyId/ai/model", isOwAdmin, academies.updateAiModel);
router.get("/:academyId/ai/image", isOwAdmin, aiImageSetting.getAcademyImageAi);
router.put("/:academyId/ai/image", isOwAdmin, aiImageSetting.updateAcademyImageAi);
router.get("/:academyId/ai/model-usage", isOwAdmin, getAiModelUsage);
router.get("/:academyId/ai/usage-limits", isOwAdManager, aiUsageLimits.getAiUsageLimits);
router.put(
  "/:academyId/ai/usage-limits",
  isOwAdManager,
  aiUsageLimits.updateAiUsageLimits
);
/* Alter 외부 MCP 서버: 학교 밖 서비스에 Alter 요청이 나가므로 소유자만 관리한다. */
router.get("/:academyId/ai/mcp-servers", isOwner, alterMcpServers.list);
router.post("/:academyId/ai/mcp-servers", isOwner, alterMcpServers.create);
router.post("/:academyId/ai/mcp-servers/:id/sync", isOwner, alterMcpServers.sync);
router.put("/:academyId/ai/mcp-servers/:id", isOwner, alterMcpServers.update);
router.delete("/:academyId/ai/mcp-servers/:id", isOwner, alterMcpServers.remove);
/* AI 원가 보고서: 제공자에 내는 값이라 소유자만 본다. */
router.get("/:academyId/ai/cost", isOwner, getAiCost);
router.get("/:academyId/plans", isOwAdmin, academies.getPlans);
router.put("/:academyId/plans", isOwner, academies.updatePlans);

/* backup */
router.get("/:academyId/backup/files", isOwAdmin, academyFileBackup.findStatus);
router.post("/:academyId/backup/files/restore", isOwAdmin, academyFileBackup.restore);
router.post("/:academyId/backup", isOwAdmin, academyBackup.createBackup);
router.put("/:academyId/restore", isOwAdmin, academyBackup.restoreBackup);
router.get("/:academyId/backup", isOwAdmin, academyBackup.findBackup);
router.delete("/:academyId/backup", isOwAdmin, academyBackup.removeBackup);

router.delete("/:academyId", isOwner, academies.remove);

/* get/delete documents */
router.get("/:academyId/:docType/:docId?", isOwAdmin, academies.findDocuments);

export { router };
