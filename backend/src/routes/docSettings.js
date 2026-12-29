import express from "express";
const router = express.Router();
import { isLoggedIn } from "../middleware/auth.js";
import * as docSettings from "../controllers/docSettings.js";

//=================================
//   DocSetting (문서번호 규칙·서명)
//=================================

router.get("/", isLoggedIn, docSettings.find);
router.put("/number", isLoggedIn, docSettings.updateNumber);
router.post("/signs", isLoggedIn, docSettings.uploadSign);
router.put("/signs", isLoggedIn, docSettings.updateSign);
router.delete("/signs", isLoggedIn, docSettings.deleteSign);

export { router };
