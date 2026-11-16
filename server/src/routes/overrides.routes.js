import { Router } from "express";
import {
    getAdvisorOverrides,
    getMyOverrides,
    getOverrideRequestDetail,
    getSlotAlternatives,
    listOverrideRequests,
    resolveOverrideRequest,
    submitOverrideRequest,
    withdrawOverrideRequest,
} from "../controllers/overrides.controller.js";
import { authenticate, requireRole, requireAdvisorInSystem } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

// Student endpoints
router.post("/", requireRole("normal_student", "advising_student"), submitOverrideRequest);
router.get("/me", requireRole("normal_student", "advising_student"), getMyOverrides);
router.patch("/:id/withdraw", requireRole("advising_student"), withdrawOverrideRequest);

// Req 43: Advisor/Coordinator list of slot-change requests
router.get("/list", requireRole("advisor", "coordinator"), listOverrideRequests);

// Req 46: Advisor/Coordinator view single request details
router.get("/:id/detail", requireRole("advisor", "coordinator"), getOverrideRequestDetail);

// Req 47: Compare alternatives — remaining seats + timetable clashes
router.get("/:id/alternatives", requireRole("advisor", "coordinator"), getSlotAlternatives);

// Legacy advisor endpoint (kept for AdvisorDashboard)
router.get("/advisor", requireRole("advisor"), getAdvisorOverrides);

// Req 48: Advisor/Coordinator approve/reject with slot swap
router.put("/:overrideId/resolve", requireRole("advisor", "coordinator"), resolveOverrideRequest);

export default router;
