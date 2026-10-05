import { Router } from "express";
import { getStudent, listStudents } from "../controllers/students.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", authenticate, requireRole("coordinator", "administrator"), listStudents);
router.get("/:id", authenticate, requireRole("coordinator", "administrator"), getStudent);

export default router;
