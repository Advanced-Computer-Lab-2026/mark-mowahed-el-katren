import { Router } from "express";
import {
    getAdvisorOverrides,
    getMyOverrides,
    resolveOverrideRequest,
    submitOverrideRequest,
} from "../controllers/overrides.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

// Task 33: Student submits override
router.post("/", requireRole("normal_student", "advising_student"), submitOverrideRequest);
router.get("/me", requireRole("normal_student", "advising_student"), getMyOverrides);

// Task 34: Advisor dashboard and actions
router.get("/advisor", requireRole("advisor"), getAdvisorOverrides);
router.put("/:overrideId/resolve", requireRole("advisor"), resolveOverrideRequest);

export default router;
