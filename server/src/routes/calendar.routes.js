import { Router } from "express";
import {
    completeGoogleAuthorization,
    disconnectCalendar,
    getCalendarStatus,
    startGoogleAuthorization,
    syncMyCalendar,
} from "../controllers/calendar.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

// Google redirects here without the application's bearer token. A one-time,
// expiring OAuth state binds the callback to the student who started it.
router.get("/google/callback", completeGoogleAuthorization);

router.use(authenticate);
router.use(requireRole("normal_student", "advising_student"));

router.get("/status", getCalendarStatus);
router.post("/google/authorize", startGoogleAuthorization);
router.post("/sync", syncMyCalendar);
router.delete("/connection", disconnectCalendar);

export default router;
