import { Router } from "express";
import {
    createCourseOffering,
    deleteCourseOffering,
    deleteCourseOfferingSlot,
    getCourseOffering,
    listCourseOfferings,
    publishCourseOffering,
    unpublishCourseOffering,
    updateCourseOffering,
} from "../controllers/offerings.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("administrator"));
router.get("/", listCourseOfferings);
router.get("/:id", getCourseOffering);
router.post("/", createCourseOffering);
router.put("/:id/publish", publishCourseOffering);
router.put("/:id/unpublish", unpublishCourseOffering);
router.put("/:id", updateCourseOffering);
router.delete("/:id/slots/:slotId", deleteCourseOfferingSlot);
router.delete("/:id", deleteCourseOffering);

export default router;
