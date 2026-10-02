import { Router } from "express";
import { createAcademicTerm, listAcademicTerms, updateAcademicTerm } from "../controllers/terms.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("administrator"));
router.get("/", listAcademicTerms);
router.post("/", createAcademicTerm);
router.put("/:id", updateAcademicTerm);

export default router;
