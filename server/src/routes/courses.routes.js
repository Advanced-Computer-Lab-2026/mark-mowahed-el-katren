import express, { Router } from "express";
import {
    createCourse,
    deleteCourse,
    getCourse,
    importCoursesCsv,
    listCourses,
    updateCourse,
} from "../controllers/courses.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("administrator"));
router.post(
    "/import",
    express.text({ type: ["text/csv", "application/csv"], limit: "2mb" }),
    importCoursesCsv
);
router.get("/", listCourses);
router.get("/:id", getCourse);
router.post("/", createCourse);
router.put("/:id", updateCourse);
router.delete("/:id", deleteCourse);

export default router;
