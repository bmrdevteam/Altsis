import express from "express";
const router = express.Router();
import { isLoggedIn } from "../middleware/auth.js";
import * as docRequests from "../controllers/docRequests.js";

//=================================
//             DocRequest (발급 신청)
//=================================

router.get("/candidates", isLoggedIn, docRequests.findCandidates);
router.get("/", isLoggedIn, docRequests.find);
router.get("/:_id", isLoggedIn, docRequests.findOne);
router.post("/", isLoggedIn, docRequests.create);
router.put("/:_id/approval", isLoggedIn, docRequests.act);
router.put("/:_id/cancel", isLoggedIn, docRequests.cancel);
router.post("/:_id/issue", isLoggedIn, docRequests.retryIssue);

export { router };
