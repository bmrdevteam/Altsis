import express from "express";
const router = express.Router();
import { isLoggedIn } from "../middleware/auth.js";
import * as archives from "../controllers/archives.js";

//=================================
//             Archive
//=================================

router.get("/bulk-lock", isLoggedIn, archives.readBulkLock);
router.post("/bulk-lock", isLoggedIn, archives.acquireBulkLock);
router.put("/bulk-lock", isLoggedIn, archives.renewBulkLock);
router.delete("/bulk-lock", isLoggedIn, archives.releaseBulkLock);
router.get("/", isLoggedIn, archives.findByRegistration);
router.put("/:_id", isLoggedIn, archives.updateByRegistration);

export { router };
