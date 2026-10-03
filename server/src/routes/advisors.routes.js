import { Router } from "express";
import { addAdvisor, listAdvisors, lookupAdvisor, removeAdvisor } from "../controllers/advisors.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("coordinator"));
router.get("/", listAdvisors);
router.get("/lookup", lookupAdvisor);
router.post("/", addAdvisor);
router.post("/remove", removeAdvisor);

export default router;
