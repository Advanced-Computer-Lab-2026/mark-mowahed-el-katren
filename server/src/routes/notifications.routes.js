import { Router } from "express";
import {
    getUnreadCount,
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from "../controllers/notifications.controller.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

// Every signed-in role has an inbox.
router.use(authenticate);
router.get("/", listNotifications);
router.get("/unread-count", getUnreadCount);
router.patch("/read-all", markAllNotificationsRead);
router.patch("/:id/read", markNotificationRead);

export default router;
