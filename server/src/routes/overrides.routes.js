import { Router } from "express";
import {
    getAdvisorOverrides,
    getMyOverrides,
    getMySlotChanges,
    getOverrideRequestDetail,
    getSlotAlternatives,
    listOverrideRequests,
    resolveOverrideRequest,
    submitOverrideRequest,
    submitSlotChangeRequest,
    withdrawSlotChangeRequest,
    withdrawOverrideRequest,
} from "../controllers/overrides.controller.js";
import { authenticate, requireRole, requireAdvisorInSystem } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

// Student endpoints
router.post("/", requireRole("normal_student", "advising_student"), submitOverrideRequest);
router.get("/me", requireRole("normal_student", "advising_student"), getMyOverrides);
router.patch("/:id/withdraw", requireRole("advising_student"), withdrawOverrideRequest);

// Req 40 and Req 41-42: advising-student slot changes use a distinct request kind.
router.post("/slot-changes", requireRole("advising_student"), submitSlotChangeRequest);
router.get("/slot-changes/me", requireRole("advising_student"), getMySlotChanges);
router.patch("/slot-changes/:id/withdraw", requireRole("advising_student"), withdrawSlotChangeRequest);

function requireSlotChangeStaff(req, res, next) {
    if (req.user?.permissionRole === "coordinator") return next();
    if (req.user?.permissionRole === "advisor") return requireAdvisorInSystem(req, res, next);
    return res.status(403).json({ message: "You do not have permission to review slot-change requests." });
}

// Req 43: Advisor/Coordinator list of slot-change requests
router.get("/list", requireRole("advisor", "coordinator"), requireSlotChangeStaff, listOverrideRequests);

// Req 46: Advisor/Coordinator view single request details
router.get("/:id/detail", requireRole("advisor", "coordinator"), requireSlotChangeStaff, getOverrideRequestDetail);

// Req 47: Compare alternatives — remaining seats + timetable clashes
router.get("/:id/alternatives", requireRole("advisor", "coordinator"), requireSlotChangeStaff, getSlotAlternatives);

// Legacy advisor endpoint (kept for AdvisorDashboard)
router.get("/advisor", requireRole("advisor"), getAdvisorOverrides);

// Req 48: Advisor/Coordinator approve/reject with slot swap
router.put("/:overrideId/resolve", requireRole("advisor", "coordinator"), resolveOverrideRequest);

export default router;
