import { Router } from "express";
import { createAcademicTerm, getCurrentTerms, listAcademicTerms, updateAcademicTerm } from "../controllers/terms.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

// Dashboards of every role show the current deadlines; managing terms stays administrator-only.
router.get("/current", authenticate, getCurrentTerms);

router.use(authenticate, requireRole("administrator"));
router.get("/", listAcademicTerms);
router.post("/", createAcademicTerm);
router.put("/:id", updateAcademicTerm);

export default router;
