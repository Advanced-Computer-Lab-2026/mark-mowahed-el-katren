import { Router } from "express";
import {
    getNotification,
    getUnreadCount,
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead,
    markNotificationUnread,
} from "../controllers/notifications.controller.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

// Every signed-in role has an inbox.
router.use(authenticate);
router.get("/", listNotifications);
router.get("/unread-count", getUnreadCount);
router.patch("/read-all", markAllNotificationsRead);
router.get("/:id", getNotification);
router.patch("/:id/read", markNotificationRead);
router.patch("/:id/unread", markNotificationUnread);

export default router;
