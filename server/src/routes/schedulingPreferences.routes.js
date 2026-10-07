import { Router } from "express";
import {
    getMySchedulingPreferences,
    listPreferenceTerms,
    saveMySchedulingPreferences,
} from "../controllers/schedulingPreferences.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("advising_student"));
router.get("/terms", listPreferenceTerms);
router.get("/me", getMySchedulingPreferences);
router.put("/me", saveMySchedulingPreferences);

export default router;
