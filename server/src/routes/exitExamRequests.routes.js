import { Router } from "express";
import {
    createExitExamRequest,
    decideExitExamRequest,
    getExitExamRequest,
    getExitExamRequestOptions,
    getMyExitExamRequests,
    listExitExamRequests,
} from "../controllers/exitExamRequests.controller.js";
import { authenticate, requireAdvisorInSystem, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

// Reqs 108 and 115: Advisor submission and an advising student's own request history.
router.get("/me", requireRole("advising_student"), getMyExitExamRequests);
router.get("/options/students/:studentId", requireRole("advisor"), requireAdvisorInSystem, getExitExamRequestOptions);
router.post("/", requireRole("advisor"), requireAdvisorInSystem, createExitExamRequest);

// Req 109 (Member 10): Coordinator queue, detail and final decision.
router.get("/", requireRole("coordinator"), listExitExamRequests);
router.get("/:id", requireRole("coordinator"), getExitExamRequest);
router.post("/:id/decision", requireRole("coordinator"), decideExitExamRequest);

export default router;
