import express from "express";
const router = express.Router();
import { isLoggedIn } from "../middleware/auth.js";
import * as docs from "../controllers/docs.js";

//=================================
//             DocIssue (발급본)
//=================================

router.get("/", isLoggedIn, docs.findIssues);
router.post("/", isLoggedIn, docs.createIssues);
router.get("/:_id/file", isLoggedIn, docs.signIssueFile);
router.get("/:_id", isLoggedIn, docs.findIssue);
router.post("/:_id/reissue", isLoggedIn, docs.reissue);
router.put("/:_id/revoke", isLoggedIn, docs.revoke);

export { router };
