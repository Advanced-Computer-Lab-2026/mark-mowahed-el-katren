import mongoose from "mongoose";
import OverrideRequest from "../models/OverrideRequest.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { getStudentSchedulingPreferenceSummary } from "../services/schedulingPreferenceLookup.js";
import { Advisor, Student, deriveAcademicStanding } from "../models/User.js";
import { deriveScheduleStatus, deriveWorkflowStatus, extraHoursForSchedule, swapsForSchedule } from "../utils/workflowStatus.js";
import { getAdvisingOverviewExtras } from "../services/advisingOverview.js";
import { getExtraHoursByStudent } from "../services/extraHoursWorkflowLookup.js";
import { getSwapRequestsByStudent } from "../services/swapRequestWorkflowLookup.js";
import { formatDate, notifyUser } from "../utils/notifyUser.js";

const MAX_SEARCH_LENGTH = 100;
const MAX_FILTER_LENGTH = 100;
const STUDENT_TYPES = ["normal", "advising"];
const MAJORS = ["CS", "DMET", "none"];
const ACADEMIC_STANDINGS = ["Probation", "Good Academic Standing"];
const WORKFLOW_STATUSES = [
    "Not Started",
    "Schedule Assigned",
    "Swap Request Open",
    "Swap Completed",
    "Swap Withdrawn",
    "Swap Expired",
    "Draft",
    "Ready for Student Review",
    "Change Request Pending",
    "Pending Approval",
    "Awaiting Payment Choice",
    "Awaiting Payment",
    "Awaiting Installment Confirmation",
    "Deferred to Next Installment",
    "Ready to Process",
    "Processed",
    "Reopened",
];
const ACCOUNT_STATUSES = ["active", "inactive"];

function readExpectedUpdatedAt(body) {
    const value = body?.expectedUpdatedAt;
    const time = typeof value === "string" ? new Date(value).getTime() : Number.NaN;
    if (Number.isNaN(time)) {
        throw httpError(400, "The student's last saved time is missing. Reload and try again.");
    }
    return new Date(time);
}

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function readParam(value, name, maxLength = MAX_FILTER_LENGTH) {
    if (value === undefined) {
        return null;
    }

    if (typeof value !== "string") {
        throw httpError(400, `${name} must be a single value.`);
    }

    const text = value.trim();
    if (text === "") {
        return null;
    }
    if (text.length > maxLength) {
        throw httpError(400, `${name} must be at most ${maxLength} characters.`);
    }

    return text;
}

function readEnumParam(value, name, allowed) {
    const text = readParam(value, name);
    if (text !== null && !allowed.includes(text)) {
        throw httpError(400, `${name} must be one of: ${allowed.join(", ")}.`);
    }
    return text;
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildStudentConditions(query) {
    const conditions = [];
    const search = readParam(query.q, "q", MAX_SEARCH_LENGTH);
    if (search !== null) {
        const pattern = new RegExp(escapeRegex(search), "i");
        conditions.push({
            $or: [{ studentId: pattern }, { fullName: pattern }, { email: pattern }],
        });
    }

    const studentType = readEnumParam(query.studentType, "studentType", STUDENT_TYPES);
    if (studentType !== null) {
        conditions.push({ studentType });
    }

    const advisor = readParam(query.advisor, "advisor");
    if (advisor !== null) {
        if (advisor === "none") {
            conditions.push({ advisor: null });
        } else if (mongoose.isValidObjectId(advisor)) {
            conditions.push({ advisor });
        } else {
            throw httpError(400, 'advisor must be "none" or a valid advisor id.');
        }
    }

    const major = readEnumParam(query.major, "major", MAJORS);
    if (major !== null) {
        conditions.push({ major: major === "none" ? null : major });
    }

    const semester = readParam(query.currentSemester, "currentSemester");
    if (semester !== null) {
        if (!/^\d+$/.test(semester)) {
            throw httpError(400, "currentSemester must be an integer from 1 to 10.");
        }
        const currentSemester = Number(semester);
        if (currentSemester < 1 || currentSemester > 10) {
            throw httpError(400, "currentSemester must be an integer from 1 to 10.");
        }
        conditions.push({ currentSemester });
    }

    const academicStanding = readEnumParam(
        query.academicStanding,
        "academicStanding",
        ACADEMIC_STANDINGS
    );
    if (academicStanding !== null) {
        conditions.push({ academicStanding });
    }

    const accountStatus = readEnumParam(query.accountStatus, "accountStatus", ACCOUNT_STATUSES);
    if (accountStatus !== null) {
        conditions.push({ isActive: accountStatus === "active" });
    }

    return {
        conditions,
        workflowStatus: readEnumParam(query.workflowStatus, "workflowStatus", WORKFLOW_STATUSES),
        blockingStep: readParam(query.blockingStep, "blockingStep"),
    };
}

function idKey(id) {
    return id.toString();
}

function latestWorkflowUpdate(schedule, pendingOverrides, extraHoursRequests = [], swapRequests = []) {
    const dates = [schedule?.updatedAt, ...pendingOverrides.map((request) => request.updatedAt),
        ...extraHoursForSchedule(schedule, extraHoursRequests).map((request) => request.updatedAt),
        ...swapsForSchedule(schedule, swapRequests).map((request) => request.updatedAt ?? request.createdAt)]
        .filter(Boolean)
        .map((date) => new Date(date));

    return dates.length ? new Date(Math.max(...dates.map((date) => date.getTime()))) : null;
}

function toStudentRow(student, schedule, pendingOverrides, extraHoursRequests = [], swapRequests = []) {
    const { workflowStatus, blockingStep } = deriveWorkflowStatus({
        schedule,
        pendingOverrides,
        studentType: student.studentType,
        extraHoursRequests,
        swapRequests,
    });

    return {
        _id: student._id,
        fullName: student.fullName,
        email: student.email,
        studentId: student.studentId ?? null,
        studentType: student.studentType,
        major: student.major ?? null,
        currentSemester: student.currentSemester,
        advisor: student.advisor
            ? {
                _id: student.advisor._id,
                fullName: student.advisor.fullName,
                email: student.advisor.email,
            }
            : null,
        workflowStatus,
        blockingStep,
        lastUpdatedAt: latestWorkflowUpdate(schedule, pendingOverrides, extraHoursRequests, swapRequests),
        academicStanding: student.academicStanding,
        isActive: student.isActive,
    };
}

const ADVISOR_POPULATE = ["advisor", "advisorHistory.advisor", "advisorHistory.assignedBy"].map((path) => ({
    path,
    select: "fullName email",
}));

/** Req 6: list normal and advising students with derived workflow information. */
export async function listStudents(req, res, next) {
    try {
        const { conditions, workflowStatus, blockingStep } = buildStudentConditions(req.query);
        const students = await Student.find(conditions.length ? { $and: conditions } : {})
            .populate("advisor", "fullName email")
            .sort({ studentId: 1, fullName: 1 });
        const studentIds = students.map((student) => student._id);

        const [schedules, pendingRequests, extraHours, swapRequests] = studentIds.length
            ? await Promise.all([
                StudentSchedule.find({ student: { $in: studentIds } }).sort({ updatedAt: -1 }),
                OverrideRequest.find({
                    student: { $in: studentIds },
                    status: "pending",
                }).sort({ updatedAt: -1 }),
                getExtraHoursByStudent(studentIds),
                getSwapRequestsByStudent(studentIds),
            ])
            : [[], [], new Map(), new Map()];

        const latestScheduleByStudent = new Map();
        for (const schedule of schedules) {
            const key = idKey(schedule.student);
            if (!latestScheduleByStudent.has(key)) {
                latestScheduleByStudent.set(key, schedule);
            }
        }

        const pendingByStudent = new Map();
        for (const request of pendingRequests) {
            const key = idKey(request.student);
            if (!pendingByStudent.has(key)) {
                pendingByStudent.set(key, []);
            }
            pendingByStudent.get(key).push(request);
        }

        const rows = students.map((student) => {
            const key = idKey(student._id);
            return toStudentRow(
                student,
                latestScheduleByStudent.get(key) ?? null,
                pendingByStudent.get(key) ?? [],
                extraHours.get(key) ?? [],
                swapRequests.get(key) ?? []
            );
        }).filter((row) => workflowStatus === null || row.workflowStatus === workflowStatus)
            .filter((row) => blockingStep === null || row.blockingStep === blockingStep);

        return res.status(200).json({ students: rows });
    } catch (error) {
        return next(error);
    }
}

/** Req 9: open a normal or advising student from the directory results. */
export async function getStudent(req, res, next) {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            throw httpError(404, "Student not found.");
        }

        const student = await Student.findById(id).populate(ADVISOR_POPULATE);
        if (!student) {
            throw httpError(404, "Student not found.");
        }

        const scheduleFilter = { student: student._id };
        if (req.query.academicTermId !== undefined) {
            if (typeof req.query.academicTermId !== "string" || !mongoose.isValidObjectId(req.query.academicTermId)) {
                throw httpError(400, "academicTermId must be a valid id.");
            }
            scheduleFilter.academicTerm = req.query.academicTermId;
        }

        const [schedule, pendingRequests, extraHours, swapRequests] = await Promise.all([
            StudentSchedule.findOne(scheduleFilter)
                .sort({ updatedAt: -1 })
                .populate("academicTerm", "academicYear season")
                .populate("scheduleGroup", "groupNumber major semester"),
            OverrideRequest.find({ student: student._id, status: "pending" })
                .sort({ updatedAt: -1 })
                .populate("course", "canonicalCode title")
                .populate("academicTerm", "academicYear season"),
            getExtraHoursByStudent([student._id]),
            getSwapRequestsByStudent([student._id]),
        ]);
        const [schedulingPreferences, advisingExtras] = student.studentType === "advising"
            ? await Promise.all([
                getStudentSchedulingPreferenceSummary(student._id, req.query.academicTermId, schedule?.academicTerm),
                getAdvisingOverviewExtras(student, schedule?.academicTerm ?? null),
            ])
            : [null, null];

        const directoryRow = toStudentRow(student, schedule, pendingRequests, extraHours.get(idKey(student._id)) ?? [],
            swapRequests.get(idKey(student._id)) ?? []);
        return res.status(200).json({
            student: {
                ...directoryRow,
                faculty: student.faculty,
                gpa: student.gpa,
                consecutiveProbationSemesters: student.consecutiveProbationSemesters,
                // The student document's own version token for Req 118 (recordSemesterStanding).
                // Not the derived `lastUpdatedAt` above, which tracks the schedule/overrides.
                updatedAt: student.updatedAt,
                isTransfer: student.isTransfer,
                transferNote: student.transferNote ?? null,
                deactivatedAt: student.deactivatedAt ?? null,
                advisorHistory: student.advisorHistory,
                ...(advisingExtras ? {
                    advisingReasons: advisingExtras.advisingReasons,
                    scheduleStatus: deriveScheduleStatus(schedule),
                    creditHourAllowance: advisingExtras.creditHourAllowance,
                    bachelorProjectEligibility: advisingExtras.bachelorProjectEligibility,
                } : {}),
                schedule: schedule
                    ? {
                        _id: schedule._id,
                        scheduleType: schedule.scheduleType,
                        status: schedule.status,
                        academicTerm: schedule.academicTerm,
                        scheduleGroup: schedule.scheduleGroup,
                        bachelorProject: schedule.bachelorProject ?? null,
                        courseCount: new Set(schedule.entries.map((entry) => idKey(entry.offering)))
                            .size,
                        assignedAt: schedule.assignedAt,
                        readyForReviewAt: schedule.readyForReviewAt,
                        updatedAt: schedule.updatedAt,
                    }
                    : null,
                schedulingPreferences,
                pendingRequests: pendingRequests.map((request) => ({
                    _id: request._id,
                    type: request.type,
                    reason: request.reason,
                    course: request.course,
                    academicTerm: request.academicTerm,
                    updatedAt: request.updatedAt,
                })),
            },
        });
    } catch (error) {
        return next(error);
    }
}

function toAdvisingStudentSummary(student) {
    return {
        _id: student._id,
        fullName: student.fullName,
        email: student.email,
        studentId: student.studentId,
        currentSemester: student.currentSemester,
        major: student.major,
        isActive: student.isActive,
        advisor: student.advisor,
        advisorHistory: student.advisorHistory,
    };
}

/**
 * Req 118: records an advising student's GPA at the end of a semester, which is the only
 * event in this app that can advance currentSemester or change academicStanding at runtime
 * (both are otherwise seed-only). Coordinator or Administrator only: a GPA is an official
 * academic record, not an advising judgment, so the student's own Advisor is deliberately
 * excluded to avoid an advisor grading their own advisee's outcome.
 *
 * The derived academicStanding and the probation-warning email are never chosen by the
 * caller: standing comes from Student's own save hook (see User.js), and the warning fires
 * automatically, exactly once, the moment consecutiveProbationSemesters first reaches 2 -
 * not on every later semester that stays on probation.
 *
 * `expectedUpdatedAt` is required and the write is an atomic conditional update (not
 * `student.save()`), so a repeat of the same submission - a double-click, a retried
 * request, or the dialog reopened without reloading - finds the record has already moved
 * and is refused with 409, instead of advancing currentSemester and the probation counter
 * a second time (Finding D05).
 */
export async function recordSemesterStanding(req, res, next) {
    try {
        const { id } = req.params;
        const student = mongoose.isValidObjectId(id) ? await Student.findById(id) : null;
        if (!student) {
            throw httpError(404, "Student not found.");
        }

        if (student.studentType !== "advising") {
            throw httpError(409, `${student.fullName} is not an advising student, so semester standing does not apply.`);
        }

        // typeof is checked before coercion: Number(true) === 1 would otherwise pass the range
        // check below and silently record a GPA of 1.00 for a boolean (Finding D06).
        const gpa = typeof req.body?.gpa === "number" ? req.body.gpa : Number.NaN;
        if (!Number.isFinite(gpa) || gpa < 0.7 || gpa > 5) {
            throw httpError(400, "gpa must be a number from 0.7 to 5.");
        }

        if (student.currentSemester >= 10) {
            throw httpError(409, `${student.fullName} is already in semester 10, the last semester tracked.`);
        }

        const expectedUpdatedAt = readExpectedUpdatedAt(req.body);
        if (expectedUpdatedAt.getTime() !== student.updatedAt.getTime()) {
            throw httpError(409, `${student.fullName}'s record changed since you opened this dialog - it may already reflect this semester's standing. Reload and try again.`);
        }

        // Mirrors the rounding Student's own gpa setter applies, so the standing predicted
        // here to decide the counter is the same standing the save hook (and the
        // findOneAndUpdate hook below) is about to derive.
        const roundedGpa = Math.round((gpa + Number.EPSILON) * 100) / 100;
        const onProbation = deriveAcademicStanding(roundedGpa) === "Probation";
        const nextSemester = student.currentSemester + 1;
        const nextConsecutiveProbation = onProbation ? student.consecutiveProbationSemesters + 1 : 0;

        // The filter re-checks updatedAt at write time, closing the race a plain save() leaves
        // open: a second request reading the same pre-update document can no longer also
        // succeed, because by the time it reaches here updatedAt has already moved.
        const updated = await Student.findOneAndUpdate(
            { _id: student._id, updatedAt: expectedUpdatedAt },
            { $set: { gpa, currentSemester: nextSemester, consecutiveProbationSemesters: nextConsecutiveProbation } },
            { new: true, runValidators: true }
        );
        if (!updated) {
            throw httpError(409, `${student.fullName}'s record changed since you opened this dialog - it may already reflect this semester's standing. Reload and try again.`);
        }

        let outcomeMessage = "";
        let warningSent = null;
        let warningPreviewUrl = null;
        if (onProbation && updated.consecutiveProbationSemesters === 2) {
            const notice = await notifyUser(updated, {
                type: "probation_warning",
                title: "Academic probation warning",
                message:
                    `You have remained on academic probation (GPA ${updated.gpa.toFixed(2)}) for two consecutive ` +
                    `semesters and are now entering semester ${updated.currentSemester}. If you do not leave ` +
                    "probation next semester, you may be exposed to termination from the university.",
                sender: req.user,
            });
            outcomeMessage = notice.outcomeMessage;
            warningSent = notice.emailSent;
            warningPreviewUrl = notice.emailPreviewUrl;
        }

        return res.json({
            message:
                `Recorded ${updated.fullName}'s semester standing: GPA ${updated.gpa.toFixed(2)}, ` +
                `now in semester ${updated.currentSemester}, academic standing ${updated.academicStanding}.` +
                outcomeMessage,
            warningSent,
            warningPreviewUrl,
            student: {
                _id: updated._id,
                fullName: updated.fullName,
                gpa: updated.gpa,
                currentSemester: updated.currentSemester,
                academicStanding: updated.academicStanding,
                consecutiveProbationSemesters: updated.consecutiveProbationSemesters,
                updatedAt: updated.updatedAt,
            },
        });
    } catch (error) {
        return next(error);
    }
}

export async function getMyAdvisor(req, res, next) {
    try {
        const student = await Student.findById(req.user._id).populate("advisor", "fullName email");

        if (!student?.advisor) {
            return res.json({ advisor: null });
        }

        const currentEntry = student.advisorHistory.find((entry) => !entry.unassignedAt);
        return res.json({
            advisor: {
                fullName: student.advisor.fullName,
                email: student.advisor.email,
                assignedAt: currentEntry?.assignedAt ?? null,
            },
        });
    } catch (error) {
        return next(error);
    }
}

export async function listAdvisingStudents(req, res, next) {
    try {
        const students = await Student.find({ studentType: "advising" })
            .sort({ fullName: 1 })
            .populate(ADVISOR_POPULATE);
        return res.json({ students: students.map(toAdvisingStudentSummary) });
    } catch (error) {
        return next(error);
    }
}

export async function assignAdvisor(req, res, next) {
    try {
        const { id } = req.params;
        const advisorId = req.body?.advisorId;

        if (typeof advisorId !== "string" || !mongoose.isValidObjectId(advisorId)) {
            throw httpError(400, "advisorId is required.");
        }

        const student = mongoose.isValidObjectId(id) ? await Student.findById(id) : null;
        if (!student) {
            throw httpError(404, "Student not found.");
        }

        if (student.studentType !== "advising") {
            throw httpError(409, `${student.fullName} is not an advising student, so they cannot have an advisor.`);
        }

        const advisor = await Advisor.findById(advisorId);
        if (!advisor) {
            throw httpError(404, "Advisor not found.");
        }

        if (!advisor.inAdvisingSystem) {
            throw httpError(409, `${advisor.fullName} is not in the advising system. Add them first.`);
        }

        if (!advisor.isActive) {
            throw httpError(409, `${advisor.fullName}'s account is deactivated.`);
        }

        if (student.advisor?.equals(advisor._id)) {
            throw httpError(409, `${advisor.fullName} is already ${student.fullName}'s advisor.`);
        }

        const now = new Date();
        const previousAdvisor = student.advisor
            ? await Advisor.findById(student.advisor).select("fullName")
            : null;

        const openEntry = student.advisorHistory.find((entry) => !entry.unassignedAt);
        if (openEntry) {
            openEntry.unassignedAt = now;
        }

        student.advisorHistory.push({
            advisor: advisor._id,
            assignedAt: now,
            assignedBy: req.user._id,
        });
        student.advisor = advisor._id;
        await student.save();

        await student.populate(ADVISOR_POPULATE);

        // Both sides are told (email + inbox): the new advisor gets the student's details,
        // and the student gets their new advisor's full name and GUC email.
        const studentDetails = [
            student.studentId,
            `semester ${student.currentSemester}`,
            student.major ?? "no major yet",
        ].filter(Boolean).join(", ");

        const [advisorNotice, studentNotice] = await Promise.all([
            notifyUser(advisor, {
                type: "student_assigned",
                relatedResource: "advisor_handover",
                relatedResourceId: student._id,
                title: `New advising student: ${student.fullName}`,
                message:
                    `${req.user.fullName} (Coordinator) assigned ${student.fullName} (${studentDetails}) to you ` +
                    `as an advising student on ${formatDate(now)}.\n` +
                    (previousAdvisor ? `Their previous advisor was ${previousAdvisor.fullName}.\n` : "") +
                    `You can contact them at ${student.email}.`,
                sender: req.user,
            }),
            notifyUser(student, {
                type: "advisor_changed",
                title: previousAdvisor ? "Your advisor has changed" : "You have been assigned an advisor",
                message:
                    `Your ${previousAdvisor ? "new " : ""}advisor is ${advisor.fullName} (${advisor.email}).\n` +
                    `${req.user.fullName} (Coordinator) made this change on ${formatDate(now)}.\n` +
                    (previousAdvisor
                        ? `Your previous advisor was ${previousAdvisor.fullName}. Your schedule, requests and plans are unchanged.`
                        : "You can contact your advisor at the email above."),
                sender: req.user,
            }),
        ]);

        return res.json({
            message:
                (previousAdvisor
                    ? `${student.fullName} was reassigned to ${advisor.fullName}.`
                    : `${advisor.fullName} was assigned to ${student.fullName}.`) +
                advisorNotice.outcomeMessage +
                studentNotice.outcomeMessage,
            student: toAdvisingStudentSummary(student),
            emailSent: advisorNotice.emailSent,
            emailPreviewUrl: advisorNotice.emailPreviewUrl,
            studentEmailSent: studentNotice.emailSent,
            studentEmailPreviewUrl: studentNotice.emailPreviewUrl,
        });
    } catch (error) {
        return next(error);
    }
}
