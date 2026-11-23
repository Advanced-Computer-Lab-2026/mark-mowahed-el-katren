import mongoose from "mongoose";
import GraduationPlan, { GRADUATION_PLAN_STATUSES } from "../models/GraduationPlan.js";
import User from "../models/User.js";
import {
    assessGraduationPlan,
    buildDraftEntries,
    findAdvisingStudent,
    getGraduationPlanningOptions,
    graduationError,
    validateExitExamSelection,
} from "../services/graduationPlanning.js";
import {
    notifyGraduationPlanDecision,
    notifyGraduationPlanSubmitted,
} from "../services/graduationNotifications.js";

const MAX_SEARCH_LENGTH = 100;
const PLAN_POPULATES = [
    { path: "student", select: "fullName email studentId major currentSemester gpa academicStanding isActive" },
    { path: "advisor", select: "fullName email" },
    { path: "exitExamRequest", select: "course courseCode courseTitle status responseNote decidedAt" },
    { path: "acceptedBy", select: "fullName email" },
    { path: "lastDecision.decidedBy", select: "fullName email" },
    { path: "decisionHistory.decidedBy", select: "fullName email" },
];

function hasOnlyKeys(value, allowed) {
    return value && typeof value === "object" && !Array.isArray(value)
        && Object.keys(value).every((key) => allowed.includes(key));
}

function readExpectedUpdatedAt(value) {
    if (typeof value !== "string") throw graduationError(400, "The current plan version is required.");
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw graduationError(400, "The current plan version is not valid.");
    return date;
}

function readAssignments(value) {
    if (!Array.isArray(value) || value.length > 100) {
        throw graduationError(400, "Course assignments must be a list of at most 100 courses.");
    }
    return value.map((assignment) => {
        if (!hasOnlyKeys(assignment, ["courseId", "academicTermId"])
            || typeof assignment.courseId !== "string"
            || typeof assignment.academicTermId !== "string"
            || !mongoose.isValidObjectId(assignment.courseId)
            || !mongoose.isValidObjectId(assignment.academicTermId)) {
            throw graduationError(400, "Every assigned course needs a valid course and academic term.");
        }
        return { courseId: assignment.courseId, academicTermId: assignment.academicTermId };
    });
}

function readExitExamRequestId(value) {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
        throw graduationError(400, "The selected exit-exam approval is not valid.");
    }
    return value;
}

function safeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function readSingleQuery(value, name) {
    if (value === undefined) return null;
    if (typeof value !== "string") throw graduationError(400, `${name} must be a single value.`);
    const trimmed = value.trim();
    return trimmed || null;
}

function readDateQuery(value, name, endOfDay = false) {
    const text = readSingleQuery(value, name);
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

function personView(user) {
    if (!user) return null;
    return {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        ...(user.studentId ? { studentId: user.studentId } : {}),
        ...(user.major !== undefined ? { major: user.major } : {}),
        ...(user.currentSemester !== undefined ? { currentSemester: user.currentSemester } : {}),
        ...(user.academicStanding ? { academicStanding: user.academicStanding } : {}),
        ...(user.isActive !== undefined ? { isActive: user.isActive } : {}),
    };
}

function planView(plan, extra = {}) {
    const exitExam = plan.exitExamRequest && plan.exitExamRequest.courseCode
        ? {
            _id: plan.exitExamRequest._id,
            course: plan.exitExamRequest.course,
            courseCode: plan.exitExamRequest.courseCode,
            courseTitle: plan.exitExamRequest.courseTitle,
            status: plan.exitExamRequest.status,
            responseNote: plan.exitExamRequest.responseNote,
            decidedAt: plan.exitExamRequest.decidedAt,
        }
        : null;
    return {
        _id: plan._id,
        student: personView(plan.student),
        advisor: personView(plan.advisor),
        status: plan.status,
        entries: plan.entries.map((entry) => ({
            course: entry.course,
            canonicalCode: entry.canonicalCode,
            title: entry.title,
            creditHours: entry.creditHours,
            academicTerm: entry.academicTerm,
            academicYear: entry.academicYear,
            season: entry.season,
            termStartDate: entry.termStartDate,
        })),
        exitExamRequest: exitExam,
        submittedAt: plan.submittedAt,
        acceptedAt: plan.acceptedAt,
        acceptedBy: personView(plan.acceptedBy),
        lastDecision: plan.lastDecision?.decision ? {
            decision: plan.lastDecision.decision,
            responseNote: plan.lastDecision.responseNote,
            decidedBy: personView(plan.lastDecision.decidedBy),
            decidedAt: plan.lastDecision.decidedAt,
        } : null,
        decisionHistory: (plan.decisionHistory ?? []).map((decision) => ({
            _id: decision._id,
            decision: decision.decision,
            responseNote: decision.responseNote,
            decidedBy: personView(decision.decidedBy),
            decidedAt: decision.decidedAt,
            submittedAt: decision.submittedAt,
        })),
        validationSnapshot: plan.validationSnapshot,
        createdAt: plan.createdAt,
        updatedAt: plan.updatedAt,
        ...extra,
    };
}

async function populatePlan(plan) {
    if (!plan) return null;
    await plan.populate(PLAN_POPULATES);
    return plan;
}

function planScope(user) {
    if (user.permissionRole === "advisor") return { advisor: user._id };
    return { status: { $in: ["submitted", "accepted"] } };
}

async function visiblePlan(user, id) {
    if (!mongoose.isValidObjectId(id)) throw graduationError(404, "Graduation plan not found.");
    const plan = await GraduationPlan.findOne({ _id: id, ...planScope(user) });
    if (!plan) throw graduationError(404, "Graduation plan not found.");
    return populatePlan(plan);
}

async function detailView(plan, user) {
    const editable = user.permissionRole === "advisor" && String(plan.advisor._id) === String(user._id) && plan.status === "draft";
    if (!editable) return planView(plan, { canEdit: false, canSubmit: false, submissionIssues: [] });
    const { issues } = await assessGraduationPlan(plan, plan.student);
    return planView(plan, { canEdit: true, canSubmit: issues.length === 0, submissionIssues: issues });
}

export async function getGraduationPlanOptions(req, res, next) {
    try {
        const options = await getGraduationPlanningOptions(req.params.studentId);
        const existing = await GraduationPlan.findOne({ student: options.student._id, advisor: req.user._id });
        return res.json({ options, existingPlanId: existing?._id ?? null });
    } catch (error) {
        return next(error);
    }
}

export async function createGraduationPlan(req, res, next) {
    try {
        if (!hasOnlyKeys(req.body, ["studentId", "entries", "exitExamRequestId"])) {
            throw graduationError(400, "Send only the student, course assignments and optional exit-exam approval.");
        }
        if (typeof req.body.studentId !== "string") throw graduationError(400, "Select an advising student.");
        const assignments = readAssignments(req.body.entries);
        const exitExamRequestId = readExitExamRequestId(req.body.exitExamRequestId);
        const student = await findAdvisingStudent(req.body.studentId);
        if (await GraduationPlan.exists({ student: student._id })) {
            throw graduationError(409, "This student is not currently available for a new graduation plan.");
        }
        const [entries, exitExamRequest] = await Promise.all([
            buildDraftEntries(student, assignments),
            validateExitExamSelection(student._id, exitExamRequestId),
        ]);
        const plan = await GraduationPlan.create({
            student: student._id,
            advisor: req.user._id,
            entries,
            exitExamRequest: exitExamRequest?._id ?? null,
        });
        await populatePlan(plan);
        return res.status(201).json({
            message: "Private graduation-plan draft saved.",
            plan: await detailView(plan, req.user),
        });
    } catch (error) {
        if (error.code === 11000) return next(graduationError(409, "This student is not currently available for a new graduation plan."));
        return next(error);
    }
}

export async function updateGraduationPlan(req, res, next) {
    try {
        if (!hasOnlyKeys(req.body, ["entries", "exitExamRequestId", "expectedUpdatedAt"])) {
            throw graduationError(400, "Send only course assignments, the optional exit-exam approval and current plan version.");
        }
        if (!mongoose.isValidObjectId(req.params.id)) throw graduationError(404, "Graduation plan not found.");
        const expectedUpdatedAt = readExpectedUpdatedAt(req.body.expectedUpdatedAt);
        const assignments = readAssignments(req.body.entries);
        const exitExamRequestId = readExitExamRequestId(req.body.exitExamRequestId);
        const current = await GraduationPlan.findOne({ _id: req.params.id, advisor: req.user._id });
        if (!current) throw graduationError(404, "Graduation plan not found.");
        if (current.status !== "draft") throw graduationError(409, "A submitted or accepted graduation plan cannot be updated.");
        const student = await findAdvisingStudent(current.student);
        const [entries, exitExamRequest] = await Promise.all([
            buildDraftEntries(student, assignments),
            validateExitExamSelection(student._id, exitExamRequestId),
        ]);
        const plan = await GraduationPlan.findOneAndUpdate(
            { _id: current._id, advisor: req.user._id, status: "draft", updatedAt: expectedUpdatedAt },
            {
                $set: { entries, exitExamRequest: exitExamRequest?._id ?? null },
                $inc: { __v: 1 },
            },
            { new: true, runValidators: true }
        );
        if (!plan) throw graduationError(409, "This graduation plan changed while you were editing it. Reload it and try again.");
        await populatePlan(plan);
        return res.json({ message: "Private graduation-plan draft saved.", plan: await detailView(plan, req.user) });
    } catch (error) {
        return next(error);
    }
}

export async function deleteGraduationPlan(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) throw graduationError(404, "Graduation plan not found.");
        const expectedUpdatedAt = readExpectedUpdatedAt(req.query.expectedUpdatedAt);
        const current = await GraduationPlan.findOne({ _id: req.params.id, advisor: req.user._id });
        if (!current) throw graduationError(404, "Graduation plan not found.");
        if (current.status !== "draft") throw graduationError(409, "A submitted or accepted graduation plan cannot be deleted.");
        const deleted = await GraduationPlan.findOneAndDelete({
            _id: current._id,
            advisor: req.user._id,
            status: "draft",
            updatedAt: expectedUpdatedAt,
        });
        if (!deleted) throw graduationError(409, "This graduation plan changed before it could be deleted. Reload it and try again.");
        return res.json({ message: "Private graduation-plan draft deleted." });
    } catch (error) {
        return next(error);
    }
}

export async function submitGraduationPlan(req, res, next) {
    try {
        if (!hasOnlyKeys(req.body, ["expectedUpdatedAt"])) {
            throw graduationError(400, "Send only the current plan version.");
        }
        const expectedUpdatedAt = readExpectedUpdatedAt(req.body.expectedUpdatedAt);
        const plan = await visiblePlan(req.user, req.params.id);
        if (plan.status !== "draft") throw graduationError(409, "Only a private draft can be submitted.");
        const { issues, snapshot } = await assessGraduationPlan(plan, plan.student);
        if (issues.length > 0) throw graduationError(409, issues.join(" "));
        const submittedAt = new Date();
        const submitted = await GraduationPlan.findOneAndUpdate(
            { _id: plan._id, advisor: req.user._id, status: "draft", updatedAt: expectedUpdatedAt },
            {
                $set: {
                    status: "submitted",
                    submittedAt,
                    acceptedAt: null,
                    acceptedBy: null,
                    validationSnapshot: snapshot,
                    lastDecision: {
                        decision: null,
                        responseNote: null,
                        decidedBy: null,
                        decidedAt: null,
                    },
                },
                $inc: { __v: 1 },
            },
            { new: true, runValidators: true }
        );
        if (!submitted) throw graduationError(409, "This graduation plan changed before submission. Reload it and try again.");
        const notificationWarning = await notifyGraduationPlanSubmitted(submitted, req.user);
        await populatePlan(submitted);
        return res.json({
            message: "Graduation plan submitted for Coordinator review.",
            notificationWarning,
            plan: planView(submitted, { canEdit: false, canSubmit: false, submissionIssues: [] }),
        });
    } catch (error) {
        return next(error);
    }
}

export async function decideGraduationPlan(req, res, next) {
    try {
        if (!hasOnlyKeys(req.body, ["decision", "responseNote", "expectedUpdatedAt"])) {
            throw graduationError(400, "Send only the decision, response note and current plan version.");
        }
        if (!["accepted", "rejected"].includes(req.body.decision)) {
            throw graduationError(400, "Decision must be accepted or rejected.");
        }
        if (typeof req.body.responseNote !== "string" || req.body.responseNote.trim().length < 5
            || req.body.responseNote.trim().length > 1000) {
            throw graduationError(400, "Provide a response note between 5 and 1000 characters.");
        }
        const expectedUpdatedAt = readExpectedUpdatedAt(req.body.expectedUpdatedAt);
        if (!mongoose.isValidObjectId(req.params.id)) throw graduationError(404, "Graduation plan not found.");
        const current = await GraduationPlan.findOne({
            _id: req.params.id,
            $or: [
                { status: { $in: ["submitted", "accepted"] } },
                { "lastDecision.decision": "rejected" },
            ],
        });
        if (!current) throw graduationError(404, "Graduation plan not found.");
        if (current.status !== "submitted") throw graduationError(409, "This graduation plan already has a final decision.");
        const accepted = req.body.decision === "accepted";
        let acceptanceSnapshot = current.validationSnapshot;
        if (accepted) {
            await populatePlan(current);
            const assessment = await assessGraduationPlan(current, current.student);
            if (assessment.issues.length > 0) {
                throw graduationError(
                    409,
                    `This graduation plan no longer passes validation. Return it for changes. ${assessment.issues.join(" ")}`
                );
            }
            acceptanceSnapshot = assessment.snapshot;
        }
        const decidedAt = new Date();
        const history = {
            decision: req.body.decision,
            responseNote: req.body.responseNote.trim(),
            decidedBy: req.user._id,
            decidedAt,
            submittedAt: current.submittedAt,
        };
        const updated = await GraduationPlan.findOneAndUpdate(
            { _id: current._id, status: "submitted", updatedAt: expectedUpdatedAt },
            {
                $set: {
                    status: accepted ? "accepted" : "draft",
                    submittedAt: accepted ? current.submittedAt : null,
                    acceptedAt: accepted ? decidedAt : null,
                    acceptedBy: accepted ? req.user._id : null,
                    validationSnapshot: accepted ? acceptanceSnapshot : null,
                    lastDecision: {
                        decision: req.body.decision,
                        responseNote: req.body.responseNote.trim(),
                        decidedBy: req.user._id,
                        decidedAt,
                    },
                },
                $push: { decisionHistory: history },
                $inc: { __v: 1 },
            },
            { new: true, runValidators: true }
        );
        if (!updated) throw graduationError(409, "This graduation plan changed before the decision was saved. Reload it and try again.");
        const notificationWarning = await notifyGraduationPlanDecision(updated, req.user, req.body.decision);
        await populatePlan(updated);
        return res.json({
            message: accepted
                ? "Graduation plan accepted. The student can now view it."
                : "Graduation plan rejected and returned to its creating Advisor as a private draft.",
            notificationWarning,
            plan: planView(updated, { canEdit: false, canSubmit: false, submissionIssues: [] }),
        });
    } catch (error) {
        return next(error);
    }
}

export async function listGraduationPlans(req, res, next) {
    try {
        const filter = planScope(req.user);
        const status = readSingleQuery(req.query.status, "status");
        if (status) {
            if (!GRADUATION_PLAN_STATUSES.includes(status)) throw graduationError(400, "Unknown graduation-plan status.");
            if (req.user.permissionRole === "coordinator" && status === "draft") {
                throw graduationError(400, "Private drafts are not visible to Coordinators.");
            }
            filter.status = status;
        }
        const advisor = readSingleQuery(req.query.advisor, "advisor");
        if (advisor) {
            if (req.user.permissionRole !== "coordinator" || !mongoose.isValidObjectId(advisor)) {
                throw graduationError(400, "Advisor filter must be a valid Advisor id.");
            }
            filter.advisor = advisor;
        }
        const submittedFrom = readDateQuery(req.query.submittedFrom, "submittedFrom");
        const submittedTo = readDateQuery(req.query.submittedTo, "submittedTo", true);
        if (submittedFrom || submittedTo) {
            if (submittedFrom && submittedTo && submittedFrom > submittedTo) {
                throw graduationError(400, "Submission start date cannot be after the end date.");
            }
            filter.submittedAt = {
                ...(submittedFrom ? { $gte: submittedFrom } : {}),
                ...(submittedTo ? { $lte: submittedTo } : {}),
            };
        }
        const q = readSingleQuery(req.query.q, "q");
        if (q) {
            if (q.length > MAX_SEARCH_LENGTH) throw graduationError(400, `Search must be at most ${MAX_SEARCH_LENGTH} characters.`);
            const pattern = new RegExp(safeRegex(q), "i");
            const people = await User.find({
                $or: [{ studentId: pattern }, { fullName: pattern }, { email: pattern }],
            }).select("_id role");
            const studentIds = people.filter((person) => person.role === "student").map((person) => person._id);
            const advisorIds = people.filter((person) => person.role === "advisor").map((person) => person._id);
            filter.$or = [{ student: { $in: studentIds } }, { advisor: { $in: advisorIds } }];
        }
        const plans = await GraduationPlan.find(filter)
            .populate(PLAN_POPULATES)
            .sort({ submittedAt: -1, updatedAt: -1, _id: -1 });
        const statusOrder = req.user.permissionRole === "coordinator"
            ? { submitted: 0, accepted: 1 }
            : { draft: 0, submitted: 1, accepted: 2 };
        plans.sort((left, right) => {
            const statusDifference = (statusOrder[left.status] ?? 99) - (statusOrder[right.status] ?? 99);
            if (statusDifference !== 0) return statusDifference;
            const leftDate = left.status === "draft" ? left.updatedAt : (left.submittedAt ?? left.updatedAt);
            const rightDate = right.status === "draft" ? right.updatedAt : (right.submittedAt ?? right.updatedAt);
            return rightDate.getTime() - leftDate.getTime();
        });
        return res.json({ plans: plans.map((plan) => planView(plan)) });
    } catch (error) {
        return next(error);
    }
}

export async function getGraduationPlan(req, res, next) {
    try {
        const plan = await visiblePlan(req.user, req.params.id);
        return res.json({ plan: await detailView(plan, req.user) });
    } catch (error) {
        return next(error);
    }
}

export async function getStudentGraduationPlan(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.studentId)) throw graduationError(404, "Graduation plan not found.");
        const filter = { student: req.params.studentId, ...planScope(req.user) };
        const plan = await GraduationPlan.findOne(filter).populate(PLAN_POPULATES);
        if (!plan) throw graduationError(404, "Graduation plan not found.");
        return res.json({ plan: await detailView(plan, req.user) });
    } catch (error) {
        return next(error);
    }
}

export async function getMyAcceptedGraduationPlan(req, res, next) {
    try {
        const plan = await GraduationPlan.findOne({ student: req.user._id, status: "accepted" }).populate(PLAN_POPULATES);
        if (!plan) throw graduationError(404, "You do not have an accepted graduation plan yet.");
        return res.json({ plan: planView(plan, { canEdit: false, canSubmit: false, submissionIssues: [] }) });
    } catch (error) {
        return next(error);
    }
}
