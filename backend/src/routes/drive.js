import express from "express";
import { isLoggedIn } from "../middleware/auth.js";
import { requireDrive } from "../middleware/drive.js";
import * as drive from "../controllers/drive.js";

const router = express.Router();

// 자료 드라이브. 켜짐은 미들웨어가, 자리와 항목의 권한은 services/drive/access.js 한 곳이 본다.
// 경로를 더하면 tests/services/drivePermissionDb.test.js의 표에도 더한다(빠지면 시험이 떨어진다).
router.use(isLoggedIn, requireDrive);

router.get("/spaces", drive.findSpaces);
router.get("/spaces/:space", drive.findSpace);
router.get("/items", drive.findItems);
router.get("/search", drive.search);
router.get("/thumbs", drive.findThumbs);
router.get("/trash", drive.findTrash);
router.get("/usage", drive.findUsage);
router.put("/limits", drive.updateLimits);

router.post("/folders", drive.addFolder);
router.post("/files/check", drive.checkNames);
router.post("/files", drive.addFile);
router.post("/import", drive.importFile);
router.get("/received/content", drive.findReceivedContent);

router.post("/items/move", drive.move);
router.post("/items/copy", drive.copy);
router.post("/items/trash", drive.trash);
router.post("/items/restore", drive.restore);

router.get("/items/:id", drive.findItem);
router.get("/items/:id/signed", drive.signFile);
router.get("/items/:id/content", drive.findContent);
router.put("/items/:id/content", drive.updateContent);
router.get("/items/:id/text", drive.findText);
router.get("/items/:id/html", drive.findHtml);
router.put("/items/:id/thumb", drive.updateThumb);
router.get("/items/:id/versions", drive.findVersions);
router.post("/items/:id/versions", drive.addVersion);
router.post("/items/:id/versions/:version/restore", drive.restoreOld);
router.patch("/items/:id", drive.update);
router.delete("/items/:id", drive.purge);

export { router };
