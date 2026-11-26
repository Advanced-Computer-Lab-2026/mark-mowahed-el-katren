import { Router } from "express";
import {
    createRemovalRequest,
    decideRemovalRequest,
    getRemovalRequest,
    getStudentContext,
    listRemovalRequests,
} from "../controllers/mandatoryRemovals.controller.js";
import { authenticate, requireAdvisorInSystem, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);
router.use((req, res, next) => (
    req.user.permissionRole === "advisor" ? requireAdvisorInSystem(req, res, next) : next()
));

// Declared before "/:id" so static paths are never read as a request ID.
router.get("/students/:studentId/context", requireRole("advisor", "coordinator", "administrator"), getStudentContext);

router.post("/", requireRole("advisor"), createRemovalRequest);
router.get("/", requireRole("coordinator"), listRemovalRequests);
router.get("/:id", requireRole("advisor", "coordinator", "administrator"), getRemovalRequest);
router.put("/:id/decision", requireRole("coordinator"), decideRemovalRequest);

export default router;
