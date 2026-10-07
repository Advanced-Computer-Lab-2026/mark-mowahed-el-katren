import { Router } from "express";
import {
    assignAdvisor,
    getMyAdvisor,
    getStudent,
    listAdvisingStudents,
    listStudents,
} from "../controllers/students.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/me/advisor", authenticate, requireRole("advising_student"), getMyAdvisor);
router.get("/advising", authenticate, requireRole("coordinator"), listAdvisingStudents);
router.put("/:id/advisor", authenticate, requireRole("coordinator"), assignAdvisor);
router.get("/", authenticate, requireRole("coordinator", "administrator"), listStudents);
router.get("/:id", authenticate, requireRole("coordinator", "administrator"), getStudent);

export default router;
