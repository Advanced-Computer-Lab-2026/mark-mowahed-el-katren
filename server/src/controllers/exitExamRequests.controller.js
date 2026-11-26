import mongoose from "mongoose";
import ExitExamRequest, { EXIT_EXAM_STATUSES } from "../models/ExitExamRequest.js";
import User from "../models/User.js";
import {
    getExitExamRequestCandidate,
    graduationError,
    validateExitExamApproval,
} from "../services/graduationPlanning.js";
import { notifyExitExamDecision, notifyExitExamRequestSubmitted } from "../services/graduationNotifications.js";

const MAX_SEARCH_LENGTH = 100;
const POPULATES = [
    { path: "student", select: "fullName email studentId major currentSemester isActive" },
    { path: "advisor", select: "fullName email" },
    { path: "decidedBy", select: "fullName email" },
];

function hasOnlyKeys(value, allowed) {
    return value && typeof value === "object" && !Array.isArray(value)
        && Object.keys(value).every((key) => allowed.includes(key));
}

function safeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function readSingle(value, name) {
    if (value === undefined) return null;
    if (typeof value !== "string") throw graduationError(400, `${name} must be a single value.`);
    return value.trim() || null;
}

function readDate(value, name, endOfDay = false) {
    const text = readSingle(value, name);
    if (!text) return null;
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(text);
    let date;
    if (dateOnly) {
        const [year, month, day] = text.split("-").map(Number);
        date = new Date(year, month - 1, day, ...(endOfDay ? [23, 59, 59, 999] : [0, 0, 0, 0]));
        if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
            throw graduationError(400, `${name} must be a valid date.`);
        }
    } else {
        date = new Date(text);
    }
    if (Number.isNaN(date.getTime())) throw graduationError(400, `${name} must be a valid date.`);
    return date;
}

function expectedUpdatedAt(value) {
    if (typeof value !== "string") throw graduationError(400, "The current request version is required.");
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw graduationError(400, "The current request version is not valid.");
    return date;
}

function personView(user) {
    if (!user) return null;
    return {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        ...(user.studentId ? { studentId: user.studentId } : {}),
        ...(user.major !== undefined ? { major: user.major } : {}),
        ...(user.currentSemester !== undefined ? { currentSemester: user.currentSemester } : {}),
        ...(user.isActive !== undefined ? { isActive: user.isActive } : {}),
    };
}

function requestView(request) {
    return {
        _id: request._id,
        student: personView(request.student),
        advisor: personView(request.advisor),
        course: request.course,
        courseCode: request.courseCode,
        courseTitle: request.courseTitle,
        reason: request.reason,
        status: request.status,
        submittedAt: request.submittedAt,
        decidedBy: personView(request.decidedBy),
        decidedAt: request.decidedAt,
        responseNote: request.responseNote,
        createdAt: request.createdAt,
        updatedAt: request.updatedAt,
    };
}

async function findRequest(id) {
    if (!mongoose.isValidObjectId(id)) throw graduationError(404, "Exit-exam request not found.");
    const request = await ExitExamRequest.findById(id).populate(POPULATES);
    if (!request) throw graduationError(404, "Exit-exam request not found.");
    return request;
}

export async function listExitExamRequests(req, res, next) {
    try {
        const filter = {};
        const status = readSingle(req.query.status, "status");
        if (status) {
            if (!EXIT_EXAM_STATUSES.includes(status)) throw graduationError(400, "Unknown exit-exam request status.");
            filter.status = status;
        }
        const advisor = readSingle(req.query.advisor, "advisor");
        if (advisor) {
            if (!mongoose.isValidObjectId(advisor)) throw graduationError(400, "Advisor filter must be a valid Advisor id.");
            filter.advisor = advisor;
        }
        const submittedFrom = readDate(req.query.submittedFrom, "submittedFrom");
        const submittedTo = readDate(req.query.submittedTo, "submittedTo", true);
        if (submittedFrom || submittedTo) {
            if (submittedFrom && submittedTo && submittedFrom > submittedTo) {
                throw graduationError(400, "Submission start date cannot be after the end date.");
            }
            filter.submittedAt = {
                ...(submittedFrom ? { $gte: submittedFrom } : {}),
                ...(submittedTo ? { $lte: submittedTo } : {}),
            };
        }
        const q = readSingle(req.query.q, "q");
        if (q) {
            if (q.length > MAX_SEARCH_LENGTH) throw graduationError(400, `Search must be at most ${MAX_SEARCH_LENGTH} characters.`);
            const pattern = new RegExp(safeRegex(q), "i");
            const people = await User.find({
                $or: [{ studentId: pattern }, { fullName: pattern }, { email: pattern }],
            }).select("_id role");
            const studentIds = people.filter((person) => person.role === "student").map((person) => person._id);
            const advisorIds = people.filter((person) => person.role === "advisor").map((person) => person._id);
            filter.$or = [
                { student: { $in: studentIds } },
                { advisor: { $in: advisorIds } },
                { courseCode: pattern },
            ];
        }
        const requests = await ExitExamRequest.find(filter)
            .populate(POPULATES)
            .sort({ submittedAt: -1, _id: -1 });
        requests.sort((left, right) => {
            const pendingDifference = Number(right.status === "pending") - Number(left.status === "pending");
            if (pendingDifference !== 0) return pendingDifference;
            return right.submittedAt.getTime() - left.submittedAt.getTime();
        });
        return res.json({ requests: requests.map(requestView) });
    } catch (error) {
        return next(error);
    }
}

export async function getExitExamRequest(req, res, next) {
    try {
        return res.json({ request: requestView(await findRequest(req.params.id)) });
    } catch (error) {
        return next(error);
    }
}

export async function getExitExamRequestOptions(req, res, next) {
    try {
        const { student, course } = await getExitExamRequestCandidate(req.params.studentId);
        const rejected = await ExitExamRequest.find({ student: student._id, status: "rejected" })
            .sort({ decidedAt: -1, _id: -1 }).populate(POPULATES);
        const rejectedRequests = rejected.map(requestView);
        if (!course) {
            return res.json({
                rejectedRequests,
                requestableCourse: null,
                existingRequest: null,
                message: "An exit-exam request is available only when exactly one failed course remains.",
            });
        }
        const existing = await ExitExamRequest.findOne({
            student: student._id,
            course: course._id,
            status: { $in: ["pending", "approved"] },
        }).populate(POPULATES);
        return res.json({
            rejectedRequests,
            requestableCourse: existing ? null : {
                _id: course._id,
                canonicalCode: course.canonicalCode,
                title: course.title,
                creditHours: course.creditHours,
                offeringSeason: course.offeringSeason,
            },
            existingRequest: existing ? requestView(existing) : null,
            message: existing
                ? existing.status === "pending"
                    ? "This course already has an exit-exam request awaiting a Coordinator decision."
                    : "An exit exam has already been approved for this course."
                : null,
        });
    } catch (error) {
        return next(error);
    }
}

export async function createExitExamRequest(req, res, next) {
    try {
        if (!hasOnlyKeys(req.body, ["studentId", "courseId", "reason"])) {
            throw graduationError(400, "Send only the advising student, failed course and explanation.");
        }
        if (typeof req.body.studentId !== "string" || !mongoose.isValidObjectId(req.body.studentId)) {
            throw graduationError(400, "Select an advising student.");
        }
        if (typeof req.body.courseId !== "string" || !mongoose.isValidObjectId(req.body.courseId)) {
            throw graduationError(400, "Select the failed course.");
        }
        if (typeof req.body.reason !== "string" || req.body.reason.trim().length < 10 || req.body.reason.trim().length > 1000) {
            throw graduationError(400, "Explain why the course cannot be placed in a valid graduation-plan term (10 to 1000 characters).");
        }

        const { student, course } = await getExitExamRequestCandidate(req.body.studentId);
        if (!course || String(course._id) !== req.body.courseId) {
            throw graduationError(409, "This student no longer has exactly one remaining failed course matching the request.");
        }
        const existing = await ExitExamRequest.findOne({
            student: student._id,
            course: course._id,
            status: { $in: ["pending", "approved"] },
        });
        if (existing) {
            throw graduationError(409, existing.status === "pending"
                ? "An exit-exam request for this course is already awaiting a decision."
                : "An exit exam has already been approved for this course.");
        }

        const request = await ExitExamRequest.create({
            student: student._id,
            advisor: req.user._id,
            course: course._id,
            courseCode: course.canonicalCode,
            courseTitle: course.title,
            reason: req.body.reason.trim(),
        });
        const notificationWarning = await notifyExitExamRequestSubmitted(request, req.user);
        await request.populate(POPULATES);
        return res.status(201).json({
            message: "Exit-exam request submitted for Coordinator review.",
            notificationWarning,
            request: requestView(request),
        });
    } catch (error) {
        if (error.code === 11000) {
            return next(graduationError(409, "An exit-exam request for this course is already awaiting a decision."));
        }
        return next(error);
    }
}

export async function getMyExitExamRequests(req, res, next) {
    try {
        const requests = await ExitExamRequest.find({ student: req.user._id })
            .populate(POPULATES)
            .sort({ submittedAt: -1, _id: -1 });
        return res.json({ requests: requests.map(requestView) });
    } catch (error) {
        return next(error);
    }
}

export async function decideExitExamRequest(req, res, next) {
    try {
        if (!hasOnlyKeys(req.body, ["decision", "responseNote", "expectedUpdatedAt"])) {
            throw graduationError(400, "Send only the decision, response note and current request version.");
        }
        if (!["approved", "rejected"].includes(req.body.decision)) {
            throw graduationError(400, "Decision must be approved or rejected.");
        }
        if (typeof req.body.responseNote !== "string" || req.body.responseNote.trim().length < 5
            || req.body.responseNote.trim().length > 1000) {
            throw graduationError(400, "Provide a response note between 5 and 1000 characters.");
        }
        const version = expectedUpdatedAt(req.body.expectedUpdatedAt);
        const current = await findRequest(req.params.id);
        if (current.status !== "pending") throw graduationError(409, "This exit-exam request already has a final decision.");
        if (req.body.decision === "approved") await validateExitExamApproval(current);
        const decidedAt = new Date();
        const request = await ExitExamRequest.findOneAndUpdate(
            { _id: current._id, status: "pending", updatedAt: version },
            {
                $set: {
                    status: req.body.decision,
                    responseNote: req.body.responseNote.trim(),
                    decidedBy: req.user._id,
                    decidedAt,
                },
                $inc: { __v: 1 },
            },
            { new: true, runValidators: true }
        );
        if (!request) throw graduationError(409, "This exit-exam request changed before the decision was saved. Reload it and try again.");
        const notificationWarning = await notifyExitExamDecision(request, req.user);
        await request.populate(POPULATES);
        return res.json({
            message: request.status === "approved"
                ? "Exit exam approved. The course may now be represented by the approval in a graduation plan."
                : "Exit exam rejected. The Advisor must place the course in a valid graduation-plan term.",
            notificationWarning,
            request: requestView(request),
        });
    } catch (error) {
        return next(error);
    }
}
