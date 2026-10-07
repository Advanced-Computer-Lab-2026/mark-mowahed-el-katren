import mongoose from "mongoose";
import Notification from "../models/Notification.js";

export async function listNotifications(req, res, next) {
    try {
        const filter = { recipient: req.user._id };
        if (req.query.unreadOnly === "true") filter.readAt = null;
        const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
        const notifications = await Notification.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit);
        return res.json({ notifications: notifications.map((notification) => notification.toJSON()) });
    } catch (error) {
        return next(error);
    }
}

export async function markNotificationRead(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: "Notification not found." });
        }
        const notification = await Notification.findOneAndUpdate(
            { _id: req.params.id, recipient: req.user._id, readAt: null },
            { $set: { readAt: new Date() } },
            { new: true }
        );
        if (!notification) {
            const existing = await Notification.exists({ _id: req.params.id, recipient: req.user._id });
            if (!existing) return res.status(404).json({ message: "Notification not found." });
            return res.json({ notification: await Notification.findById(req.params.id) });
        }
        return res.json({ notification: notification.toJSON() });
    } catch (error) {
        return next(error);
    }
}

export async function markAllNotificationsRead(req, res, next) {
    try {
        const result = await Notification.updateMany(
            { recipient: req.user._id, readAt: null },
            { $set: { readAt: new Date() } }
        );
        return res.json({ markedRead: result.modifiedCount });
    } catch (error) {
        return next(error);
    }
}
