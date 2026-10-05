import { Router } from "express";
import { updateAccountStatus } from "../controllers/users.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.patch(
    "/:id/account-status",
    authenticate,
    requireRole("administrator"),
    updateAccountStatus
);

export default router;
