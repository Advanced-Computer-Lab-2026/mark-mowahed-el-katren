import { Router } from "express";
import { getMyWallet } from "../controllers/wallet.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("advising_student"));
router.get("/me", getMyWallet);

export default router;
