import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import SchedulingPreference, { SCHEDULING_DAYS, SCHEDULING_PREFERENCE_TYPES } from "../models/SchedulingPreference.js";

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function rejectUnexpectedFields(item, allowedFields, index) {
    const unexpectedField = Object.keys(item).find((key) => !allowedFields.has(key));
    if (unexpectedField) {
        throw httpError(400, `preferences[${index}].${unexpectedField} is not valid for this preference type.`);
    }
}

// Also used by the advisor schedule examples, so both read preferences the same way.
export function validatePreferenceItems(value) {
    if (!Array.isArray(value)) throw httpError(400, "preferences must be an array.");
    const priorities = new Set();
    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
    const dayTypes = new Set(["preferred_day", "avoided_day", "desired_day_off"]);
    const timeTypes = new Set(["preferred_time_range", "avoided_time_range"]);

    return value.map((item, index) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
            throw httpError(400, `preferences[${index}] must be an object.`);
        }
        const { type, priority } = item;
        if (!SCHEDULING_PREFERENCE_TYPES.includes(type)) {
            throw httpError(400, `preferences[${index}].type must be one of: ${SCHEDULING_PREFERENCE_TYPES.join(", ")}.`);
        }
        if (!Number.isInteger(priority) || priority < 1 || priorities.has(priority)) {
            throw httpError(400, "Each preference must have a unique positive integer priority.");
        }
        priorities.add(priority);

        if (dayTypes.has(type)) {
            rejectUnexpectedFields(item, new Set(["type", "priority", "day"]), index);
            if (!SCHEDULING_DAYS.includes(item.day)) {
                throw httpError(400, `preferences[${index}].day must be one of: ${SCHEDULING_DAYS.join(", ")}.`);
            }
            return { type, priority, day: item.day };
        }

        if (timeTypes.has(type)) {
            rejectUnexpectedFields(item, new Set(["type", "priority", "day", "startTime", "endTime"]), index);
            if (!SCHEDULING_DAYS.includes(item.day) || !timePattern.test(item.startTime ?? "") || !timePattern.test(item.endTime ?? "")) {
                throw httpError(400, `preferences[${index}] requires a valid day, startTime and endTime (HH:mm).`);
            }
            if (item.startTime >= item.endTime) throw httpError(400, `preferences[${index}].startTime must be before endTime.`);
            return { type, priority, day: item.day, startTime: item.startTime, endTime: item.endTime };
        }

        rejectUnexpectedFields(item, new Set(["type", "priority", "groupNumber"]), index);
        const groupNumber = typeof item.groupNumber === "string" ? item.groupNumber.trim() : "";
        if (!groupNumber || groupNumber.length > 50) {
            throw httpError(400, `preferences[${index}].groupNumber must be a non-empty string of at most 50 characters.`);
        }
        return { type, priority, groupNumber };
    }).sort((left, right) => left.priority - right.priority);
}

export async function listPreferenceTerms(req, res, next) {
    try {
        const terms = await AcademicTerm.find({}, "academicYear season advisingDeadline")
            .sort({ advisingDeadline: -1 });
        return res.json({ terms });
    } catch (error) {
        return next(error);
    }
}

export async function getMySchedulingPreferences(req, res, next) {
    try {
        const termId = req.query.academicTermId;
        if (typeof termId !== "string" || !mongoose.isValidObjectId(termId)) {
            throw httpError(400, "A valid academicTermId query parameter is required.");
        }
        const academicTerm = await AcademicTerm.findById(termId).select("academicYear season advisingDeadline");
        if (!academicTerm) throw httpError(404, "Academic term not found.");

        const preference = await SchedulingPreference.findOne({ student: req.user._id, academicTerm: academicTerm._id });
        return res.json({ academicTerm, preference: preference?.toJSON() ?? null });
    } catch (error) {
        return next(error);
    }
}

export async function saveMySchedulingPreferences(req, res, next) {
    try {
        const body = req.body ?? {};
        const termId = body.academicTermId;
        if (typeof termId !== "string" || !mongoose.isValidObjectId(termId)) {
            throw httpError(400, "A valid academicTermId is required.");
        }
        if (Object.keys(body).some((key) => !["academicTermId", "preferences", "note"].includes(key))) {
            throw httpError(400, "Only academicTermId, preferences and note may be provided.");
        }
        if (typeof body.note !== "undefined" && (typeof body.note !== "string" || body.note.length > 1000)) {
            throw httpError(400, "note must be a string of at most 1000 characters.");
        }

        const academicTerm = await AcademicTerm.findById(termId).select("advisingDeadline");
        if (!academicTerm) throw httpError(404, "Academic term not found.");
        if (Date.now() > academicTerm.advisingDeadline.getTime()) {
            throw httpError(403, "The advising deadline has passed. Scheduling preferences can no longer be changed.");
        }

        const preferences = validatePreferenceItems(body.preferences);
        const filter = { student: req.user._id, academicTerm: academicTerm._id };
        const existing = await SchedulingPreference.exists(filter);
        const preference = await SchedulingPreference.findOneAndUpdate(
            filter,
            {
                $set: {
                    preferences,
                    note: typeof body.note === "string" ? body.note.trim() : "",
                    submittedAt: new Date(),
                },
                $setOnInsert: filter,
            },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );

        return res.status(existing ? 200 : 201).json({
            message: existing ? "Scheduling preferences updated successfully." : "Scheduling preferences submitted successfully.",
            preference: preference.toJSON(),
        });
    } catch (error) {
        if (error?.code === 11000) return next(httpError(409, "Scheduling preferences for this term were changed simultaneously. Reload and try again."));
        return next(error);
    }
}
