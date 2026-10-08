import { Router } from "express";
import {
    createScheduleGroupTemplate,
    getScheduleGroupOptions,
    getScheduleGroupTemplate,
    listScheduleGroupTemplates,
    updateScheduleGroupTemplate,
} from "../controllers/scheduleGroups.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("coordinator"));
router.get("/options", getScheduleGroupOptions);
router.get("/", listScheduleGroupTemplates);
router.post("/", createScheduleGroupTemplate);
router.get("/:id", getScheduleGroupTemplate);
router.put("/:id", updateScheduleGroupTemplate);

export default router;
