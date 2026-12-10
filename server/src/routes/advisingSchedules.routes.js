import { Router } from "express";
import {
    createDraft,
    getDraft,
    getDraftValidation,
    getOfferingSessions,
    listDraftTerms,
    listEligibleCourses,
    removeBachelorProject,
    saveDraft,
    setBachelorProject,
} from "../controllers/advisingSchedules.controller.js";
import { markReadyForReview, processSchedule, reopenSchedule } from "../controllers/advisingReview.controller.js";
import { assignCourseSessions } from "../controllers/advisingSessions.controller.js";
import { suggestScheduleExamples } from "../controllers/scheduleSuggestions.controller.js";
import { authenticate, requireAdvisorInSystem } from "../middleware/auth.js";

const router = Router();

// Reqs 62, 70, 74, 75, 76, 77, 78, 80, 82: Advisors in the advising system and Coordinators.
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
router.put("/:scheduleId/bachelor-project", setBachelorProject);
router.delete("/:scheduleId/bachelor-project", removeBachelorProject);
router.get("/:scheduleId/eligible-courses", listEligibleCourses);
router.get("/:scheduleId/validation", getDraftValidation);
router.get("/:scheduleId/offerings/:offeringId/sessions", getOfferingSessions);
// Reqs 76, 77, 78 (Member 3): assign, change or remove a course's sessions, moving seats atomically.
router.put("/:scheduleId/offerings/:offeringId/sessions", assignCourseSessions);
// Req 80 (Member 3): mark a complete, valid draft ready for the student to review.
router.post("/:scheduleId/ready-for-review", markReadyForReview);
// Req 81 (Member 8): finalize a valid schedule after review and record its processed version.
router.post("/:scheduleId/process", processSchedule);
// Req 82 (Member 3): reopen a processed schedule with a reason; it returns to draft.
router.post("/:scheduleId/reopen", reopenSchedule);
// Extra feature 5 (Member 1): verified timetable examples for a draft; previews only, nothing is saved.
router.post("/:scheduleId/suggestions", suggestScheduleExamples);

export default router;
