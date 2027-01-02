import express from "express";
const router = express.Router();
import { isLoggedIn } from "../middleware/auth.js";
import * as templates from "../controllers/templates.js";
import * as edits from "../controllers/templateEdit.js";
import * as files from "../controllers/templateFiles.js";
import { catalog } from "../controllers/templateCatalog.js";
import { publicSiteLimiter } from "../middleware/publicLimiter.js";

//=================================
//        Template (#2778)
//=================================
// 종류마다의 권한(보드 활동: 보드 권한, 관리자 양식: 학교 관리자)과 보이는 범위는 컨트롤러·서비스가 본다.

router.post("/", isLoggedIn, templates.create);
router.get("/", isLoggedIn, templates.find);
// 파일로 올리기와 기본 템플릿 맞추기(#2804). 누가 어느 범위로 올리는지는 컨트롤러가 본다(기본 템플릿은 소유자만).
router.post("/file", isLoggedIn, files.upload);
router.get("/defaults", isLoggedIn, files.planDefaults);
router.post("/defaults", isLoggedIn, files.applyDefaults);
// 소개 페이지의 「템플릿」. 저장소의 기본 템플릿만 로그인 없이 보인다.
router.get("/catalog", publicSiteLimiter, catalog);
router.get("/:_id", isLoggedIn, templates.findOne);
router.get("/:_id/file", isLoggedIn, files.download);
router.post("/:_id/apply/preview", isLoggedIn, templates.previewApply);
router.post("/:_id/apply", isLoggedIn, templates.apply);
// 수정(#2818): 작성자만 한다 — 이름·설명·분류·공유 범위, 내용 바꾸기.
router.put("/:_id", isLoggedIn, edits.update);
router.delete("/:_id", isLoggedIn, templates.remove);

export { router };
