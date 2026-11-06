import { Router } from "express";
import {
    createDraft,
    getDraft,
    getDraftValidation,
    getOfferingSessions,
    listDraftTerms,
    listEligibleCourses,
    saveDraft,
} from "../controllers/advisingSchedules.controller.js";
import { authenticate, requireAdvisorInSystem } from "../middleware/auth.js";

const router = Router();

// Reqs 62, 70, 74, 75: Advisors in the advising system and Coordinators.
function requireDraftStaff(req, res, next) {
    const role = req.user?.permissionRole;
    if (role === "coordinator") {
        return next();
    }
    if (role === "advisor") {
        return requireAdvisorInSystem(req, res, next);
    }
    return res.status(403).json({ message: "You do not have permission to do this." });
}

router.use(authenticate, requireDraftStaff);

// Declared before "/:scheduleId" so "students" is never read as a schedule ID.
router.get("/students/:studentId/terms", listDraftTerms);
router.post("/students/:studentId", createDraft);

router.get("/:scheduleId", getDraft);
router.put("/:scheduleId", saveDraft);
router.get("/:scheduleId/eligible-courses", listEligibleCourses);
router.get("/:scheduleId/validation", getDraftValidation);
router.get("/:scheduleId/offerings/:offeringId/sessions", getOfferingSessions);

export default router;
