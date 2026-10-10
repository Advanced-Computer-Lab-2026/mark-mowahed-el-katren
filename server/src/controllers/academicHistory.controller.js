import mongoose from "mongoose";
import { Student } from "../models/User.js";
import { buildAcademicHistory } from "../services/academicHistory.js";
import { streamTranscriptPdf } from "../services/transcriptPdf.js";

const ACADEMIC_YEAR_PATTERN = /^\d{4}\/\d{4}$/;

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function readAcademicYear(query) {
    if (query.academicYear === undefined) {
        return null;
    }

    if (typeof query.academicYear !== "string" || !ACADEMIC_YEAR_PATTERN.test(query.academicYear.trim())) {
        throw httpError(400, "academicYear must use the form YYYY/YYYY.");
    }

    return query.academicYear.trim();
}

async function findAdvisingStudent(id) {
    if (!mongoose.isValidObjectId(id)) {
        throw httpError(404, "Advising student not found.");
    }

    const student = await Student.findOne({ _id: id, studentType: "advising" });
    if (!student) {
        throw httpError(404, "Advising student not found.");
    }

    return student;
}

export async function getMyAcademicHistory(req, res, next) {
    try {
        const academicYear = readAcademicYear(req.query);
        const academicHistory = await buildAcademicHistory(req.user, {
            academicYear,
            includeMandatoryCandidates: false,
        });
        return res.status(200).json({ academicHistory });
    } catch (error) {
        return next(error);
    }
}

export async function downloadMyTranscript(req, res, next) {
    try {
        const academicYear = readAcademicYear(req.query);
        const academicHistory = await buildAcademicHistory(req.user, {
            academicYear,
            includeMandatoryCandidates: false,
        });
        streamTranscriptPdf(res, academicHistory);
        return undefined;
    } catch (error) {
        return next(error);
    }
}

export async function getStudentAcademicHistory(req, res, next) {
    try {
        const student = await findAdvisingStudent(req.params.id);
        const academicYear = readAcademicYear(req.query);
        const academicHistory = await buildAcademicHistory(student, {
            academicYear,
            includeMandatoryCandidates: true,
        });
        return res.status(200).json({ academicHistory });
    } catch (error) {
        return next(error);
    }
}

export async function downloadStudentTranscript(req, res, next) {
    try {
        const student = await findAdvisingStudent(req.params.id);
        const academicYear = readAcademicYear(req.query);
        const academicHistory = await buildAcademicHistory(student, {
            academicYear,
            includeMandatoryCandidates: false,
        });
        streamTranscriptPdf(res, academicHistory);
        return undefined;
    } catch (error) {
        return next(error);
    }
}
