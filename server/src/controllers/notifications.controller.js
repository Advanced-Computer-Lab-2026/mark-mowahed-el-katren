import mongoose from "mongoose";
import Notification from "../models/Notification.js";

const LIST_LIMIT = 100;

// Every query is scoped to req.user, so a user can only ever see or change their own notifications.

export async function listNotifications(req, res, next) {
    try {
        const [notifications, unreadCount] = await Promise.all([
            Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).limit(LIST_LIMIT),
            Notification.countDocuments({ recipient: req.user._id, isRead: false }),
        ]);

        return res.json({ notifications, unreadCount });
    } catch (error) {
        return next(error);
    }
}

export async function getUnreadCount(req, res, next) {
    try {
        const unreadCount = await Notification.countDocuments({ recipient: req.user._id, isRead: false });
        return res.json({ unreadCount });
    } catch (error) {
        return next(error);
    }
}

export async function markNotificationRead(req, res, next) {
    try {
        const { id } = req.params;

        // A malformed id can't match anything; answer 404 instead of a 500 CastError.
        const notification = mongoose.isValidObjectId(id)
            ? await Notification.findOne({ _id: id, recipient: req.user._id })
            : null;

        if (!notification) {
            return res.status(404).json({ message: "Notification not found." });
        }

        if (!notification.isRead) {
            notification.set({ isRead: true, readAt: new Date() });
            await notification.save();
        }

        return res.json({ notification });
    } catch (error) {
        return next(error);
    }
}

export async function markAllNotificationsRead(req, res, next) {
    try {
        const { modifiedCount } = await Notification.updateMany(
            { recipient: req.user._id, isRead: false },
            { $set: { isRead: true, readAt: new Date() } }
        );

        return res.json({ message: `${modifiedCount} notification(s) marked as read.`, modifiedCount });
    } catch (error) {
        return next(error);
    }
}
