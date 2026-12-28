import express from "express";
import { isLoggedIn } from "../middleware/auth.js";
import * as quizExams from "../controllers/quizExams.js";

const router = express.Router();

router.get("/:form", isLoggedIn, quizExams.findMine);
router.post("/:form/start", isLoggedIn, quizExams.start);
router.put("/:form/answers", isLoggedIn, quizExams.saveAnswers);
router.post("/:form/leave", isLoggedIn, quizExams.leave);
router.post("/:form/finish", isLoggedIn, quizExams.finish);
router.get("/:form/attempts", isLoggedIn, quizExams.findAttempts);
router.put("/:form/extra-time", isLoggedIn, quizExams.addTime);
router.put("/:form/rows/:row/scores", isLoggedIn, quizExams.gradeByHand);

export { router };
