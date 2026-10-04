import { Router } from "express";
import { getAdvisingStudent, listAdvisingStudents } from "../controllers/advisingStudents.controller.js";
import { authenticate, requireAdvisorInSystem, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("advisor"), requireAdvisorInSystem);

// Req 50-52: list, search and filter all advising students.
router.get("/", listAdvisingStudents);

// Req 53: open one advising student's details.
router.get("/:id", getAdvisingStudent);

export default router;
