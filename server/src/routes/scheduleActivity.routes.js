import { Router } from "express";
import { listScheduleActivity, listStudentScheduleActivity } from "../controllers/scheduleActivity.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();
router.use(authenticate, requireRole("coordinator", "administrator"));

router.get("/students/:studentId", listStudentScheduleActivity);
router.get("/", listScheduleActivity);

export default router;
