import { Router } from "express";
import {
    createGraduationPlan,
    decideGraduationPlan,
    deleteGraduationPlan,
    getGraduationPlan,
    getGraduationPlanOptions,
    getMyAcceptedGraduationPlan,
    getStudentGraduationPlan,
    listGraduationPlans,
    submitGraduationPlan,
    updateGraduationPlan,
} from "../controllers/graduationPlans.controller.js";
import { authenticate, requireAdvisorInSystem, requireRole } from "../middleware/auth.js";

const router = Router();

function requirePlanStaff(req, res, next) {
    if (req.user?.permissionRole === "coordinator") return next();
    if (req.user?.permissionRole === "advisor") return requireAdvisorInSystem(req, res, next);
    return res.status(403).json({ message: "You do not have permission to do this." });
}

router.use(authenticate);

router.get("/me/accepted", requireRole("advising_student"), getMyAcceptedGraduationPlan);

router.get("/options/students/:studentId", requireRole("advisor"), requireAdvisorInSystem, getGraduationPlanOptions);
router.post("/", requireRole("advisor"), requireAdvisorInSystem, createGraduationPlan);

router.get("/", requirePlanStaff, listGraduationPlans);
router.get("/students/:studentId", requirePlanStaff, getStudentGraduationPlan);
router.get("/:id", requirePlanStaff, getGraduationPlan);

router.put("/:id", requireRole("advisor"), requireAdvisorInSystem, updateGraduationPlan);
router.delete("/:id", requireRole("advisor"), requireAdvisorInSystem, deleteGraduationPlan);
router.post("/:id/submit", requireRole("advisor"), requireAdvisorInSystem, submitGraduationPlan);
router.post("/:id/decision", requireRole("coordinator"), decideGraduationPlan);

export default router;
