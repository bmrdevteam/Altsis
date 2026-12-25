import express from "express";
const router = express.Router();
import { isLoggedIn } from "../middleware/auth.js";
import * as templates from "../controllers/templates.js";

//=================================
//        Template (#2778)
//=================================
// 종류마다의 권한(보드 활동: 보드 권한, 관리자 양식: 학교 관리자)과 보이는 범위는 컨트롤러·서비스가 본다.

router.post("/", isLoggedIn, templates.create);
router.get("/", isLoggedIn, templates.find);
router.get("/:_id", isLoggedIn, templates.findOne);
router.post("/:_id/apply/preview", isLoggedIn, templates.previewApply);
router.post("/:_id/apply", isLoggedIn, templates.apply);
// 「전체」로 올리기·내리기(#2798)는 소유자만 한다(컨트롤러가 본다).
router.put("/:_id/scope", isLoggedIn, templates.updateScope);
router.delete("/:_id", isLoggedIn, templates.remove);

export { router };
