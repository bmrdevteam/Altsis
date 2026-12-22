import express from "express";
const router = express.Router();
import * as files from "../controllers/files.js";
import { isOwner, isLoggedIn, isOwAdmin } from "../middleware/auth.js";
import { exportDocument } from "./documentExportHandler.js";

//=================================
//             File
//=================================

router.post("/archive", isLoggedIn, files.uploadArchive);
router.get("/archive/signed", isLoggedIn, files.signArchive);

router.post("/form", isLoggedIn, files.uploadFormFile);
router.get("/document/signed", isLoggedIn, files.signDocument);

router.get("/backup/signed", isOwAdmin, files.signBackup);

// 글 에디터 문서를 Word 파일로 바꿔 돌려준다(저장하지 않는다).
router.post("/document-export", isLoggedIn, exportDocument);

export { router };
