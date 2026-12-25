import express from "express";
const router = express.Router();
import { isLoggedIn } from "../middleware/auth.js";
import * as templates from "../controllers/templates.js";
import * as sharing from "../controllers/templateSharing.js";
import * as files from "../controllers/templateFiles.js";

//=================================
//        Template (#2778)
//=================================
// 종류마다의 권한(보드 활동: 보드 권한, 관리자 양식: 학교 관리자)과 보이는 범위는 컨트롤러·서비스가 본다.

router.post("/", isLoggedIn, templates.create);
router.get("/", isLoggedIn, templates.find);
// 파일로 올리기와 기본 템플릿 넣기(#2804). 누가 어느 범위로 올리는지는 컨트롤러가 본다(「전체」와 기본 템플릿은 소유자만).
router.post("/file", isLoggedIn, files.upload);
router.post("/defaults", isLoggedIn, files.addDefaults);
router.get("/:_id", isLoggedIn, templates.findOne);
router.get("/:_id/file", isLoggedIn, files.download);
router.post("/:_id/apply/preview", isLoggedIn, templates.previewApply);
router.post("/:_id/apply", isLoggedIn, templates.apply);
// 「전체」로 올리기·내리기(#2798·#2801)는 소유자만 한다(컨트롤러가 본다).
router.put("/:_id/scope", isLoggedIn, sharing.updateScope);
// 「공개 요청」(#2801): 만든 사람·학원 관리자가 하고 거둔다. 소유자는 거절만 한다.
router.put("/:_id/publish-request", isLoggedIn, sharing.updatePublishRequest);
router.delete("/:_id", isLoggedIn, templates.remove);

export { router };
