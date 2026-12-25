import express from "express";
import { isLoggedIn } from "../middleware/auth.js";
import { resolveMaterialFeatures } from "../middleware/material.js";
import * as materials from "../controllers/materials.js";

const router = express.Router();

// 자료 모아보기(#2386). 기능 켜짐은 미들웨어가, 범위별 권한은 서비스가 화면과 같은 판정으로 본다.
router.use(isLoggedIn, resolveMaterialFeatures);
router.get("/", materials.find);
router.get("/responses", materials.findMyResponses);
router.get("/files/signed", materials.signFile);
router.delete("/files", materials.removeFile);

export { router };
