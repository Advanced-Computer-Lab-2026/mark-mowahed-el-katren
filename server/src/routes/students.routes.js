import { Router } from "express";
import {
    assignAdvisor,
    getMyAdvisor,
    getStudent,
    listAdvisingStudents,
    listStudents,
    recordSemesterStanding,
} from "../controllers/students.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { askAdvisorHandover, readAdvisorHandover } from "../controllers/advisorHandover.controller.js";

const router = Router();

router.get("/me/advisor", authenticate, requireRole("advising_student"), getMyAdvisor);
router.get("/advising", authenticate, requireRole("coordinator"), listAdvisingStudents);
router.put("/:id/advisor", authenticate, requireRole("coordinator"), assignAdvisor);
router.get("/:id/advisor-handover", authenticate, requireRole("advisor"), readAdvisorHandover);
router.post("/:id/advisor-handover/questions", authenticate, requireRole("advisor"), askAdvisorHandover);
// Req 118: official GPA entry, not an advising judgment, so Advisor is deliberately excluded.
router.put("/:id/semester-standing", authenticate, requireRole("coordinator", "administrator"), recordSemesterStanding);
router.get("/", authenticate, requireRole("coordinator", "administrator"), listStudents);
router.get("/:id", authenticate, requireRole("coordinator", "administrator"), getStudent);

export default router;
