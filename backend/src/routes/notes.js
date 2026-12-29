import express from "express";
import { isLoggedIn } from "../middleware/auth.js";
import * as notes from "../controllers/notes.js";

const router = express.Router();

// 본인 메모지. 모든 경로가 요청한 사람의 것만 다룬다(services/personalNotes.js).
router.get("/", isLoggedIn, notes.find);
router.post("/", isLoggedIn, notes.create);
router.put("/:kind/:id", isLoggedIn, notes.update);
router.put("/:kind/:id/complete", isLoggedIn, notes.complete);
router.put("/:kind/:id/reopen", isLoggedIn, notes.reopen);
router.delete("/:kind/:id", isLoggedIn, notes.remove);

export { router };
