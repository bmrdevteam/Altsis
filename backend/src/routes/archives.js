import express from "express";
const router = express.Router();
import { isLoggedIn } from "../middleware/auth.js";
import * as archives from "../controllers/archives.js";
import * as bulkLocks from "../controllers/archiveBulkLocks.js";
import { findHistory } from "../controllers/archiveHistories.js";

//=================================
//             Archive
//=================================

router.get("/bulk-lock", isLoggedIn, bulkLocks.readBulkLock);
router.post("/bulk-lock", isLoggedIn, bulkLocks.acquireBulkLock);
router.put("/bulk-lock", isLoggedIn, bulkLocks.renewBulkLock);
router.delete("/bulk-lock", isLoggedIn, bulkLocks.releaseBulkLock);
router.post("/history/search", isLoggedIn, findHistory);
router.get("/", isLoggedIn, archives.findByRegistration);
router.put("/:_id", isLoggedIn, archives.updateByRegistration);

export { router };
