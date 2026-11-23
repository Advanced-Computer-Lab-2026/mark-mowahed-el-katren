import { Router } from "express";
import {
    decideExitExamRequest,
    getExitExamRequest,
    listExitExamRequests,
} from "../controllers/exitExamRequests.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

// Req 109 belongs to Member 10. Member 8's future Req 108 writer creates the
// pending records; this router deliberately does not add a competing create route.
router.use(authenticate, requireRole("coordinator"));
router.get("/", listExitExamRequests);
router.get("/:id", getExitExamRequest);
router.post("/:id/decision", decideExitExamRequest);

export default router;
