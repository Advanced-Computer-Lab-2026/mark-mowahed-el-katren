import mongoose from "mongoose";
import ScheduleActivity, { SCHEDULE_ACTIVITY_ACTIONS } from "../models/ScheduleActivity.js";
import AcademicTerm from "../models/AcademicTerm.js";
import { Student } from "../models/User.js";

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

function httpError(statusCode, message) {
    return Object.assign(new Error(message), { statusCode });
}

function readPositiveInteger(value, name, fallback, maximum) {
    if (value === undefined || value === "") return fallback;
    if (typeof value !== "string" || !/^\d+$/.test(value)) {
        throw httpError(400, `${name} must be a positive whole number.`);
    }
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number < 1 || number > maximum) {
        throw httpError(400, `${name} must be from 1 to ${maximum}.`);
    }
    return number;
}

function serializeActivity(activity) {
    return {
        id: activity._id,
        studentRecordId: activity.student?._id ?? activity.student,
        studentId: activity.studentId || activity.student?.studentId || null,
        academicTerm: activity.academicTerm ? {
            season: activity.academicTerm.season,
            academicYear: activity.academicTerm.academicYear,
        } : null,
        action: activity.action,
        scheduleVersion: activity.scheduleVersion,
        actorName: activity.actorName,
        actorEmail: activity.actorEmail,
        actorRole: activity.actorRole,
        occurredAt: activity.occurredAt,
        reason: activity.reason,
    };
}

// ─── Reqs 124-125: filter by action/date range, search by student ID or staff name/email ──

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A date-only range bound covers the whole calendar day it names, so "to 1 November" includes
 * everything that happened that day instead of stopping at its first instant. Bounds are read
 * in the server's own timezone, matching the dates staff see in the history.
 */
function readBoundary(value, name, edge) {
    if (DATE_ONLY.test(value)) {
        const [year, month, day] = value.split("-").map(Number);
        const date = edge === "end"
            ? new Date(year, month - 1, day, 23, 59, 59, 999)
            : new Date(year, month - 1, day, 0, 0, 0, 0);
        // Date parts out of range roll over into the next month instead of failing.
        if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
            throw httpError(400, `${name} must be a valid date.`);
        }
        return date;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw httpError(400, `${name} must be a valid date.`);
    return date;
}

function buildQueryFilter(query) {
    const filter = {};

    if (query.action !== undefined && query.action !== "") {
        if (!SCHEDULE_ACTIVITY_ACTIONS.includes(query.action)) {
            throw httpError(400, `action must be one of: ${SCHEDULE_ACTIVITY_ACTIONS.join(", ")}.`);
        }
        filter.action = query.action;
    }

    const occurredAt = {};
    if (query.occurredFrom !== undefined && query.occurredFrom !== "") {
        occurredAt.$gte = readBoundary(query.occurredFrom, "occurredFrom", "start");
    }
    if (query.occurredTo !== undefined && query.occurredTo !== "") {
        occurredAt.$lte = readBoundary(query.occurredTo, "occurredTo", "end");
    }
    if (Object.keys(occurredAt).length > 0) filter.occurredAt = occurredAt;

    const q = typeof query.q === "string" ? query.q.trim() : "";
    if (q.length > 100) throw httpError(400, "Search query must be 100 characters or fewer.");
    if (q.length > 0) {
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(escaped, "i");
        filter.$or = [{ studentId: re }, { actorName: re }, { actorEmail: re }];
    }

    return filter;
}

async function readActivities(filter, query, res) {
    const page = readPositiveInteger(query.page, "page", 1, 1000000);
    const limit = readPositiveInteger(query.limit, "limit", DEFAULT_LIMIT, MAX_LIMIT);
    const [rows, total] = await Promise.all([
        ScheduleActivity.find(filter)
            .populate({ path: "student", model: Student, select: "studentId" })
            .populate({ path: "academicTerm", model: AcademicTerm, select: "season academicYear" })
            .sort({ occurredAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit),
        ScheduleActivity.countDocuments(filter),
    ]);

    return res.json({
        activities: rows.map(serializeActivity),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
}

export async function listScheduleActivity(req, res, next) {
    try {
        return await readActivities(buildQueryFilter(req.query), req.query, res);
    } catch (error) {
        return next(error);
    }
}

export async function listStudentScheduleActivity(req, res, next) {
    try {
        const { studentId } = req.params;
        if (!mongoose.isValidObjectId(studentId)) throw httpError(404, "Advising student not found.");
        const student = await Student.findOne({ _id: studentId, studentType: "advising" }).select("_id");
        if (!student) throw httpError(404, "Advising student not found.");
        return await readActivities({ student: student._id, ...buildQueryFilter(req.query) }, req.query, res);
    } catch (error) {
        return next(error);
    }
}
