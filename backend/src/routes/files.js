import express from "express";
const router = express.Router();
import * as files from "../controllers/files.js";
import { readDocument } from "../controllers/formFiles.js";
import { isOwner, isLoggedIn, isOwAdmin } from "../middleware/auth.js";
import { exportDocument } from "./documentExportHandler.js";
import { readDocumentFile } from "./documentReadHandler.js";

//=================================
//             File
//=================================

router.post("/archive", isLoggedIn, files.uploadArchive);
router.get("/archive/signed", isLoggedIn, files.signArchive);

router.post("/form", isLoggedIn, files.uploadFormFile);
router.get("/document/signed", isLoggedIn, files.signDocument);
router.get("/document/body", isLoggedIn, readDocument);

router.get("/backup/signed", isOwAdmin, files.signBackup);

// 글 에디터 문서를 Word 파일로 바꿔 돌려준다(저장하지 않는다).
router.post("/document-export", isLoggedIn, exportDocument);
// 고른 워드·한글 파일을 읽어 문서로 시작할 내용을 돌려준다(저장하지 않는다).
router.post("/document-read", isLoggedIn, readDocumentFile);

export { router };
