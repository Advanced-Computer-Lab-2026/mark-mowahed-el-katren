import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import SchedulingPreference from "../models/SchedulingPreference.js";

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function normalizeTermId(value) {
    if (value === null || value === undefined || value === "") return null;
    const id = typeof value === "object" && value._id ? value._id.toString() : String(value);
    if (!mongoose.isValidObjectId(id)) throw httpError(400, "academicTermId must be a valid id.");
    return id;
}

function serializePreference(preference) {
    if (!preference) return null;
    return {
        academicTerm: preference.academicTerm,
        preferences: [...preference.preferences].sort((left, right) => left.priority - right.priority),
        note: preference.note,
        submittedAt: preference.submittedAt,
        updatedAt: preference.updatedAt,
    };
}

export async function getStudentSchedulingPreferenceSummary(studentId, requestedTermId, fallbackTermId) {
    const termId = normalizeTermId(requestedTermId) ?? normalizeTermId(fallbackTermId);
    const filter = { student: studentId };

    if (termId) {
        const academicTerm = await AcademicTerm.findById(termId).select("academicYear season advisingDeadline");
        if (!academicTerm) throw httpError(404, "Academic term not found.");
        filter.academicTerm = academicTerm._id;
    }

    const preference = await SchedulingPreference.findOne(filter)
        .sort({ updatedAt: -1 })
        .populate("academicTerm", "academicYear season advisingDeadline");
    return serializePreference(preference);
}
