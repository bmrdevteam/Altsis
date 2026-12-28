import express from "express";
const router = express.Router();
import * as schools from "../controllers/schools.js";
import { updateNotificationEvents } from "../controllers/schoolNotifications.js";
import { findSubjectItems, updateSubjectItems } from "../controllers/schoolSubjectItems.js";
import { removeLogo, updateLogo } from "../controllers/schoolLogo.js";
import { isAdManager, isAdmin, isLoggedIn } from "../middleware/auth.js";
import { requireSchoolManagerParam } from "../middleware/schoolManagerAuth.js";
import { requireAcademyAlter } from "../middleware/alter.js";

//=================================
//             School
//=================================

router.post("/", isAdmin, schools.create);

router.get(
  "/:_id/dashboard",
  isAdManager,
  requireSchoolManagerParam,
  schools.dashboard
);
router.get("/:_id/subjectItems", isAdManager, requireSchoolManagerParam, findSubjectItems);
router.put("/:_id/subjectItems", isAdManager, requireSchoolManagerParam, updateSubjectItems);
router.get("/:_id?", isLoggedIn, schools.find);

router.put(
  "/:_id/formArchive",
  isAdManager,
  requireSchoolManagerParam,
  schools.updateFormArchive
);
router.put(
  "/:_id/features",
  isAdManager,
  requireSchoolManagerParam,
  schools.updateFeatureFlags
);
router.put(
  "/:_id/boardCreationPermission",
  isAdManager,
  requireSchoolManagerParam,
  schools.updateBoardCreationPermission
);
// 학교 전체 알림. 두 번째 주소는 새로 고치지 않은 옛 화면이 부른다.
router.put(
  ["/:_id/notificationEvents", "/:_id/boardNotificationEvents"],
  isAdManager,
  requireSchoolManagerParam,
  updateNotificationEvents
);
router.put("/:_id/logo", isAdManager, requireSchoolManagerParam, updateLogo);
router.delete("/:_id/logo", isAdManager, requireSchoolManagerParam, removeLogo);
router.put(
  "/:_id/links",
  isAdManager,
  requireSchoolManagerParam,
  schools.updateLinks
);
router.put(
  "/:_id/goalDisplay",
  isAdManager,
  requireSchoolManagerParam,
  schools.updateGoalDisplay
);

router.get(
  "/:_id/ai-config",
  isAdManager,
  requireSchoolManagerParam,
  requireAcademyAlter,
  schools.findAiConfig
);
router.put(
  "/:_id/ai-config",
  isAdManager,
  requireSchoolManagerParam,
  requireAcademyAlter,
  schools.updateAiConfig
);
router.get(
  "/:_id/ai-library",
  isAdManager,
  requireSchoolManagerParam,
  requireAcademyAlter,
  schools.listAiLibrary
);
router.post(
  "/:_id/ai-library",
  isAdManager,
  requireSchoolManagerParam,
  requireAcademyAlter,
  schools.createAiLibraryItem
);
router.post(
  "/:_id/ai-library/upload",
  isAdManager,
  requireSchoolManagerParam,
  requireAcademyAlter,
  schools.uploadAiLibraryItem
);
router.put(
  "/:_id/ai-library/:itemId",
  isAdManager,
  requireSchoolManagerParam,
  requireAcademyAlter,
  schools.updateAiLibraryItem
);
router.get(
  "/:_id/ai-library/:itemId/download",
  isAdManager,
  requireSchoolManagerParam,
  requireAcademyAlter,
  schools.downloadAiLibraryItem
);
router.delete(
  "/:_id/ai-library/:itemId",
  isAdManager,
  requireSchoolManagerParam,
  requireAcademyAlter,
  schools.deleteAiLibraryItem
);

// 삭제된 기록 양식 (휴지통) 관리
router.put(
  "/:_id/deletedFormArchive/:label/restore",
  isAdManager,
  requireSchoolManagerParam,
  schools.restoreFormArchive
);
router.delete(
  "/:_id/deletedFormArchive/:label",
  isAdManager,
  requireSchoolManagerParam,
  schools.removeFormArchive
);

router.delete("/:_id", isAdmin, schools.remove);

export { router };
