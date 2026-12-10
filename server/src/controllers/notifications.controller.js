import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import ExitExamRequest from "../models/ExitExamRequest.js";
import MandatoryCourseRemovalRequest from "../models/MandatoryCourseRemovalRequest.js";

// Records whose page lives inside a student's record. The recipient already received this notification,
// so returning the related student's ID only lets the "Open" link reach that record (2026-11-27).
const STUDENT_SCOPED = {
    exit_exam_request: ExitExamRequest,
    MandatoryCourseRemovalRequest,
};

async function attachRelatedStudents(rows) {
    for (const [resource, Model] of Object.entries(STUDENT_SCOPED)) {
        const matching = rows.filter((row) => row.relatedResource === resource && row.relatedResourceId);
        if (!matching.length) continue;
        const records = await Model.find({ _id: { $in: matching.map((row) => row.relatedResourceId) } }).select("student").lean();
        const students = new Map(records.map((record) => [String(record._id), record.student ? String(record.student) : null]));
        for (const row of matching) row.relatedStudentId = students.get(String(row.relatedResourceId)) ?? null;
    }
    return rows;
}

const LIST_LIMIT = 100;

// Older notifications stored the request ObjectId in their prose. Resolve only
// recipient-owned notifications, in one batch, without rewriting audit history.
async function presentNotifications(notifications) {
    const rows = await attachRelatedStudents(notifications.map((notification) => notification.toJSON()));
    const legacyPattern = /\bExtra-hours request ([a-f0-9]{24})\b/i;
    const legacy = rows.filter((row) => row.type.startsWith("extra_hours_") && legacyPattern.test(row.message));
    if (!legacy.length) return rows;
    const ids = [...new Set(legacy.map((row) => row.message.match(legacyPattern)[1]))];
    const requests = await ExtraHoursRequest.find({ _id: { $in: ids } })
        .select("student").populate("student", "studentId").lean();
    const studentIds = new Map(requests.map((request) => [String(request._id), request.student?.studentId]));
    for (const row of legacy) {
        row.message = row.message.replace(legacyPattern, (_match, id) => {
            const studentId = studentIds.get(id);
            return studentId ? `Extra-hours request for student ${studentId}` : "Extra-hours request";
        });
    }
    return rows;
}

export async function listNotifications(req, res, next) {
    try {
        const filter = { recipient: req.user._id };
        if (req.query.unreadOnly === "true") {
            filter.isRead = { $ne: true };
        }
        // Inbox search: the subject, the text and who sent it.
        const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
        if (q) {
            const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
            filter.$or = [{ title: pattern }, { message: pattern }, { senderName: pattern }, { senderEmail: pattern }];
        }
        const requestedLimit = Number.parseInt(req.query.limit, 10);
        const limit = Math.min(Math.max(requestedLimit || 50, 1), LIST_LIMIT);
        // Pages reach the complete history (previously page 2 repeated page 1). Fetch one extra row to know whether more exist.
        const requestedPage = Number.parseInt(req.query.page, 10);
        const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 10000) : 1;
        const rows = await Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit + 1);
        const hasMore = rows.length > limit;
        const notifications = hasMore ? rows.slice(0, limit) : rows;
        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: { $ne: true },
        });
        return res.json({ notifications: await presentNotifications(notifications), unreadCount, page, hasMore });
    } catch (error) {
        return next(error);
    }
}

export async function getUnreadCount(req, res, next) {
    try {
        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: { $ne: true },
        });
        return res.json({ unreadCount });
    } catch (error) {
        return next(error);
    }
}

async function findOwnNotification(req) {
    if (!mongoose.isValidObjectId(req.params.id)) return null;
    return Notification.findOne({ _id: req.params.id, recipient: req.user._id });
}

// One inbox item, for a link straight to it. Only the recipient can open it.
export async function getNotification(req, res, next) {
    try {
        const notification = await findOwnNotification(req);
        if (!notification) {
            return res.status(404).json({ message: "Notification not found." });
        }
        return res.json({ notification: (await presentNotifications([notification]))[0] });
    } catch (error) {
        return next(error);
    }
}

export async function markNotificationUnread(req, res, next) {
    try {
        const notification = await findOwnNotification(req);
        if (!notification) {
            return res.status(404).json({ message: "Notification not found." });
        }
        if (notification.isRead) {
            notification.set({ isRead: false, readAt: null });
            await notification.save();
        }
        return res.json({ notification: (await presentNotifications([notification]))[0] });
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
        if (!notification.isRead) {
            notification.set({ isRead: true, readAt: new Date() });
            await notification.save();
        }
        return res.json({ notification: (await presentNotifications([notification]))[0] });
    } catch (error) {
        return next(error);
    }
}

export async function markAllNotificationsRead(req, res, next) {
    try {
        const result = await Notification.updateMany(
            { recipient: req.user._id, isRead: { $ne: true } },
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
