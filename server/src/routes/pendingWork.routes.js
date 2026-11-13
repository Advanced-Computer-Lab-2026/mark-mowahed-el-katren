import { Router } from "express";
import { getPendingWork } from "../controllers/pendingWork.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

/**
 * Req 122: the coordinator's pending-work dashboard (Member 4).
 *
 * Coordinator only, as the requirement states. Read-only: there is no write route, so a
 * derived status cannot be overwritten by anyone, advisor included.
 */
const router = Router();

router.use(authenticate, requireRole("coordinator"));

router.get("/", getPendingWork);

export default router;
