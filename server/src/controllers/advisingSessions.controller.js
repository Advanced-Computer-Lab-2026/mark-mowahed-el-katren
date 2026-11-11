import mongoose from "mongoose";
import CourseOffering from "../models/CourseOffering.js";
import StudentSchedule from "../models/StudentSchedule.js";
import {
    SESSION_FIELDS,
    STALE_SCHEDULE_MESSAGE,
    applyCourseSessions,
    describeSessionChanges,
} from "../services/sessionAssignment.js";
import { editBlockedReason, findDraft, serializeDraft } from "./advisingSchedules.controller.js";

/**
 * Reqs 76 and 77 (Member 3): assign or change an advising student's lecture, tutorial and lab
 * sessions for one course chosen in their draft. The body names the course's whole session
 * choice, so one call assigns new sessions, moves assigned ones to other groups, or leaves a
 * type unassigned. Seats move atomically in services/sessionAssignment.js.
 */

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

const DRAFT_NOT_FOUND = "Draft schedule not found.";
const NOT_IN_TERM = "This course isn't offered in this draft's term.";

function isTransactionUnavailable(error) {
    return error?.code === 20
        || error?.codeName === "IllegalOperation"
        || /transactions are not supported|Transaction numbers are only allowed/i.test(error?.message ?? "");
}

// Each field is a session ID, or null / "" / absent for "not assigned".
function readSessionChoice(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw httpError(400, "Choose the sessions to assign.");
    }
    const choice = {};
    for (const { type, field } of SESSION_FIELDS) {
        const value = body[field];
        if (value === undefined || value === null || value === "") {
            choice[field] = null;
        } else if (typeof value === "string" && mongoose.isValidObjectId(value)) {
            choice[field] = value;
        } else {
            throw httpError(400, `The chosen ${type} session is not valid.`);
        }
    }
    return choice;
}

function readExpectedUpdatedAt(body) {
    const value = body?.expectedUpdatedAt;
    const time = typeof value === "string" ? new Date(value).getTime() : Number.NaN;
    if (Number.isNaN(time)) {
        throw httpError(400, "The draft's last saved time is missing. Reload the draft and try again.");
    }
    return new Date(time);
}

export async function assignCourseSessions(req, res, next) {
    const dbSession = await mongoose.startSession();
    try {
        const { scheduleId, offeringId } = req.params;
        if (!mongoose.isValidObjectId(scheduleId)) {
            throw httpError(404, DRAFT_NOT_FOUND);
        }
        if (!mongoose.isValidObjectId(offeringId)) {
            throw httpError(404, NOT_IN_TERM);
        }
        const choice = readSessionChoice(req.body);
        const expectedUpdatedAt = readExpectedUpdatedAt(req.body);

        let result;
        let code = "";

        await dbSession.withTransaction(async () => {
            // Read inside the transaction, so a retry after a write conflict sees the winner's changes.
            const schedule = await StudentSchedule.findOne({ _id: scheduleId, scheduleType: "advising" })
                .populate("student")
                .populate("academicTerm")
                .session(dbSession);
            if (!schedule || !schedule.student || !schedule.academicTerm) {
                throw httpError(404, DRAFT_NOT_FOUND);
            }

            const blockedReason = editBlockedReason(schedule);
            if (blockedReason) {
                throw httpError(409, blockedReason);
            }
            if (expectedUpdatedAt.getTime() !== schedule.updatedAt.getTime()) {
                throw httpError(409, STALE_SCHEDULE_MESSAGE);
            }

            const offering = await CourseOffering.findById(offeringId).populate("course").session(dbSession);
            if (!offering?.course || !offering.academicTerm.equals(schedule.academicTerm._id)) {
                throw httpError(404, NOT_IN_TERM);
            }
            code = offering.course.canonicalCode;
            if (!schedule.selectedCourses.some((id) => id.equals(offering._id))) {
                throw httpError(409, `${code} isn't one of the draft's saved courses. Add it and save the draft before assigning its sessions.`);
            }
            if (!offering.isPublished) {
                throw httpError(409, `${code} isn't published, so its sessions can't be assigned.`);
            }

            result = await applyCourseSessions({ schedule, offering, choice, actorId: req.user._id, dbSession });
        });

        const saved = await findDraft(scheduleId);
        return res.status(200).json({
            message: describeSessionChanges(code, result.changes),
            changed: result.changed,
            changes: result.changes,
            schedule: await serializeDraft(saved),
        });
    } catch (error) {
        if (isTransactionUnavailable(error)) {
            return next(httpError(503, "Sessions can't be changed because the database doesn't support transactions. Nothing was changed. Contact the system administrator."));
        }
        return next(error);
    } finally {
        await dbSession.endSession();
    }
}
