import express from "express";
const router = express.Router();
import { isLoggedIn } from "../middleware/auth.js";
import * as docs from "../controllers/docs.js";

//=================================
//             Docs (문서 자료)
//=================================

router.get("/data", isLoggedIn, docs.findData);

export { router };
