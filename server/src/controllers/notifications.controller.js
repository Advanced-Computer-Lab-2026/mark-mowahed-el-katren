import mongoose from "mongoose";
import Notification from "../models/Notification.js";

const LIST_LIMIT = 100;

export async function listNotifications(req, res, next) {
    try {
        const filter = { recipient: req.user._id };
        if (req.query.unreadOnly === "true") {
            filter.$or = [{ readAt: null }, { isRead: false }];
        }
        const requestedLimit = Number.parseInt(req.query.limit, 10);
        const limit = Math.min(Math.max(requestedLimit || 50, 1), LIST_LIMIT);
        const notifications = await Notification.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit);
        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            $or: [{ readAt: null }, { isRead: false }],
        });
        return res.json({ notifications: notifications.map((notification) => notification.toJSON()), unreadCount });
    } catch (error) {
        return next(error);
    }
}

export async function getUnreadCount(req, res, next) {
    try {
        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            $or: [{ readAt: null }, { isRead: false }],
        });
        return res.json({ unreadCount });
    } catch (error) {
        return next(error);
    }
}

export async function markNotificationRead(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: "Notification not found." });
        }
        const notification = await Notification.findOne({ _id: req.params.id, recipient: req.user._id });
        if (!notification) {
            return res.status(404).json({ message: "Notification not found." });
        }
        if (!notification.isRead || !notification.readAt) {
            notification.set({ isRead: true, readAt: new Date() });
            await notification.save();
        }
        return res.json({ notification: notification.toJSON() });
    } catch (error) {
        return next(error);
    }
}

export async function markAllNotificationsRead(req, res, next) {
    try {
        const result = await Notification.updateMany(
            { recipient: req.user._id, $or: [{ readAt: null }, { isRead: false }] },
            { $set: { readAt: new Date(), isRead: true } }
        );
        return res.json({
            message: `${result.modifiedCount} notification(s) marked as read.`,
            markedRead: result.modifiedCount,
            modifiedCount: result.modifiedCount,
        });
    } catch (error) {
        return next(error);
    }
}
