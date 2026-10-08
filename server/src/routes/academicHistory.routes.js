import { Router } from "express";
import {
    downloadMyTranscript,
    downloadStudentTranscript,
    getMyAcademicHistory,
    getStudentAcademicHistory,
} from "../controllers/academicHistory.controller.js";
import { authenticate, requireAdvisorInSystem, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

router.get("/me/pdf", requireRole("advising_student"), downloadMyTranscript);
router.get("/me", requireRole("advising_student"), getMyAcademicHistory);

function requireHistoryStaff(req, res, next) {
    const role = req.user?.permissionRole;
    if (role === "coordinator" || role === "administrator") {
        return next();
    }
    if (role === "advisor") {
        return requireAdvisorInSystem(req, res, next);
    }
    return res.status(403).json({ message: "You do not have permission to do this." });
}

router.get("/students/:id/pdf", requireHistoryStaff, downloadStudentTranscript);
router.get("/students/:id", requireHistoryStaff, getStudentAcademicHistory);

export default router;
