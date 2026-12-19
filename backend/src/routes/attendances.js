import express from "express";
const router = express.Router();
import * as attendances from "../controllers/attendances.js";
import { isLoggedIn } from "../middleware/auth.js";

//=================================
//             Attendance
//=================================

router.get("/", isLoggedIn, attendances.find);

router.put("/", isLoggedIn, attendances.update);

router.post("/mark-all", isLoggedIn, attendances.markAllPresent);

export { router };
