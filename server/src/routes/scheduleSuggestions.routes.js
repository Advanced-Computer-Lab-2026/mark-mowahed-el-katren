import { Router } from "express";
import { createScheduleSuggestionsController } from "../controllers/scheduleSuggestions.controller.js";
import { authenticate as defaultAuthenticate, requireAdvisorInSystem as defaultRequireAdvisorInSystem } from "../middleware/auth.js";

/**
 * Routes for Advisor AI schedule examples (Extra Feature #5; Member 10), mounted at
 * `/api/schedule-suggestions`. Matches `advisingSchedules.routes.js` staff access:
 * coordinators and advisors in the advising system only.
 */
export function createScheduleSuggestionsRouter(deps = {}) {
    const router = Router();
    const authenticate = deps.authenticate ?? defaultAuthenticate;
    const requireAdvisorInSystem = deps.requireAdvisorInSystem ?? defaultRequireAdvisorInSystem;
    const { requestScheduleSuggestions } = createScheduleSuggestionsController(deps);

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
    router.post("/:scheduleId", requestScheduleSuggestions);

    return router;
}

export default createScheduleSuggestionsRouter();
