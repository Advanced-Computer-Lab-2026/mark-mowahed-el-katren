import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";

function validationError(message) {
    const error = new Error(message);
    error.statusCode = 400;
    return error;
}

function parseDate(value, fieldName) {
    if (value === null || value === undefined || value === "") {
        throw validationError(`${fieldName} is required.`);
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        throw validationError(`${fieldName} must be a valid date.`);
    }

    return date;
}

export async function listAcademicTerms(req, res, next) {
    try {
        const terms = await AcademicTerm.find().sort({ academicYear: -1, season: 1 });
        return res.json({ terms });
    } catch (error) {
        return next(error);
    }
}

const TERM_DATE_FIELDS = "academicYear season termStartDate termEndDate teachingStartDate teachingEndDate advisingDeadline swapDeadline";

/**
 * The terms a dashboard needs, for any signed-in user: the one running now, and the ones whose
 * advising and swap deadlines come next. Each is null when no term qualifies.
 */
export async function getCurrentTerms(req, res, next) {
    try {
        const now = new Date();
        const [runningTerm, advisingTerm, swapTerm] = await Promise.all([
            AcademicTerm.findOne({ termStartDate: { $lte: now }, termEndDate: { $gte: now } }).select(TERM_DATE_FIELDS),
            AcademicTerm.findOne({ advisingDeadline: { $gt: now } }).sort({ advisingDeadline: 1 }).select(TERM_DATE_FIELDS),
            AcademicTerm.findOne({ swapDeadline: { $gt: now } }).sort({ swapDeadline: 1 }).select(TERM_DATE_FIELDS),
        ]);
        return res.json({ runningTerm, advisingTerm, swapTerm });
    } catch (error) {
        return next(error);
    }
}

export async function createAcademicTerm(req, res, next) {
    try {
        const rawBody = req.body ?? {};

        const academicYear = typeof rawBody.academicYear === "string" ? rawBody.academicYear.trim() : "";
        const season = typeof rawBody.season === "string" ? rawBody.season.trim() : "";

        if (!academicYear) {
            throw validationError("academicYear is required.");
        }

        if (!/^\d{4}\/\d{4}$/.test(academicYear)) {
            throw validationError("academicYear must use the format YYYY/YYYY.");
        }

        if (!/^(Winter|Spring|Summer)$/.test(season)) {
            throw validationError("season must be one of: Winter, Spring, Summer.");
        }

        const payload = {
            academicYear,
            season,
            registrationStartDate: parseDate(rawBody.registrationStartDate, "registrationStartDate"),
            registrationEndDate: parseDate(rawBody.registrationEndDate, "registrationEndDate"),
            termStartDate: parseDate(rawBody.termStartDate, "termStartDate"),
            termEndDate: parseDate(rawBody.termEndDate, "termEndDate"),
            teachingStartDate: parseDate(rawBody.teachingStartDate, "teachingStartDate"),
            teachingEndDate: parseDate(rawBody.teachingEndDate, "teachingEndDate"),
            advisingDeadline: parseDate(rawBody.advisingDeadline, "advisingDeadline"),
            swapDeadline: parseDate(rawBody.swapDeadline, "swapDeadline"),
            createdBy: req.user?._id ?? null,
        };

        const term = await AcademicTerm.create(payload);

        return res.status(201).json({
            message: "Academic term created successfully.",
            term,
        });
    } catch (error) {
        if (error?.code === 11000) {
            const duplicateError = new Error("An academic term for this academic year and season already exists.");
            duplicateError.statusCode = 409;
            return next(duplicateError);
        }

        return next(error);
    }
}

export async function updateAcademicTerm(req, res, next) {
    try {
        const { id } = req.params;
        const rawBody = req.body ?? {};

        if (!id) {
            throw validationError("Term id is required.");
        }

        // A malformed ID is a missing term, not a server error (previously a 500 with the cast message).
        if (!mongoose.isValidObjectId(id)) {
            const error = new Error("Academic term not found.");
            error.statusCode = 404;
            throw error;
        }

        const term = await AcademicTerm.findById(id);
        if (!term) {
            const error = new Error("Academic term not found.");
            error.statusCode = 404;
            throw error;
        }

        const updatePayload = {};

        if (rawBody.academicYear !== undefined) {
            const academicYear = typeof rawBody.academicYear === "string" ? rawBody.academicYear.trim() : "";
            if (!academicYear) {
                throw validationError("academicYear is required.");
            }
            if (!/^\d{4}\/\d{4}$/.test(academicYear)) {
                throw validationError("academicYear must use the format YYYY/YYYY.");
            }
            updatePayload.academicYear = academicYear;
        }

        if (rawBody.season !== undefined) {
            const season = typeof rawBody.season === "string" ? rawBody.season.trim() : "";
            if (!/^(Winter|Spring|Summer)$/.test(season)) {
                throw validationError("season must be one of: Winter, Spring, Summer.");
            }
            updatePayload.season = season;
        }

        const dateFieldNames = [
            "registrationStartDate",
            "registrationEndDate",
            "termStartDate",
            "termEndDate",
            "teachingStartDate",
            "teachingEndDate",
            "advisingDeadline",
            "swapDeadline",
        ];

        for (const fieldName of dateFieldNames) {
            if (rawBody[fieldName] !== undefined) {
                updatePayload[fieldName] = parseDate(rawBody[fieldName], fieldName);
            }
        }

        if (Object.keys(updatePayload).length === 0) {
            return res.json({ message: "No academic term fields were provided for update.", term });
        }

        term.set(updatePayload);
        await term.save();

        return res.json({
            message: "Academic term updated successfully.",
            term,
        });
    } catch (error) {
        if (error?.code === 11000) {
            const duplicateError = new Error("An academic term for this academic year and season already exists.");
            duplicateError.statusCode = 409;
            return next(duplicateError);
        }

        return next(error);
    }
}
