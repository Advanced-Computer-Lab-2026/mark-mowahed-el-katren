import mongoose from "mongoose";
import ScheduleActivity from "../models/ScheduleActivity.js";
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
        return await readActivities({}, req.query, res);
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
        return await readActivities({ student: student._id }, req.query, res);
    } catch (error) {
        return next(error);
    }
}
