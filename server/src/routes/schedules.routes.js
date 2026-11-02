import { Router } from "express";
import {
    assignStudentToGroup,
    downloadMySchedulePdf,
    getMyCourseDetails,
    getMyCourses,
    getMySchedule,
    getMySwapOptions,
    getStudentSchedule,
    listScheduleGroups,
    removeNonMandatoryCourse,
} from "../controllers/schedules.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

const students = requireRole("normal_student", "advising_student");

// Req 31 / 32 / 33 / 34 (own data). Declared before "/students/:studentId" routes.
router.get("/me", students, getMySchedule);
// Req 49: download processed schedule as PDF.
router.get("/me/pdf", students, downloadMySchedulePdf);
router.get("/me/courses", students, getMyCourses);
router.get("/me/courses/:offeringId", students, getMyCourseDetails);
router.get("/me/swap-options", requireRole("normal_student"), getMySwapOptions);

// Req 31: staff viewing a student's schedule.
router.get("/students/:studentId", requireRole("advisor", "coordinator", "administrator"), getStudentSchedule);

// Req 72: only an assigned in-system advisor or coordinator may edit an advising draft.
router.delete("/advising/:studentId/courses/:offeringId", requireRole("advisor", "coordinator"), removeNonMandatoryCourse);

router.get("/groups", requireRole("coordinator"), listScheduleGroups);

// Req 30: assign or reassign a normal student to a standard schedule group.
router.put("/students/:studentId/standard-group", requireRole("coordinator"), assignStudentToGroup);

export default router;
