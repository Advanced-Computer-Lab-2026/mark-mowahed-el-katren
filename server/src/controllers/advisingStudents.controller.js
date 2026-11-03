import mongoose from "mongoose";
import OverrideRequest, { OVERRIDE_TYPES } from "../models/OverrideRequest.js";
import StudentSchedule, { STUDENT_SCHEDULE_STATUSES } from "../models/StudentSchedule.js";
import { studentIdsForTranscriptReason, transcriptFlagsForStudents } from "../services/academicHistory.js";
import { getStudentSchedulingPreferenceSummary } from "../services/schedulingPreferenceLookup.js";
import { Student } from "../models/User.js";
import { deriveScheduleStatus, deriveWorkflowStatus, extraHoursForSchedule } from "../utils/workflowStatus.js";
import { getExtraHoursByStudent } from "../services/extraHoursWorkflowLookup.js";

const MAX_SEARCH_LENGTH = 100;

// Student-field reasons filter in the query. Transcript reasons are resolved
// from academic history before the student query runs.
const ADVISING_REASONS = {
    probation: { label: "Probation", condition: { academicStanding: "Probation" } },
    transfer: { label: "Transfer", condition: { isTransfer: true } },
    undeclared_major: { label: "Undeclared major", condition: { major: null } },
    unattended: { label: "Unattended courses" },
    failed_season: { label: "More than two failed courses in a season" },
};

const TRANSCRIPT_REASONS = new Set(["unattended", "failed_season"]);

const MAJOR_FILTERS = ["CS", "DMET", "none"];
const SCHEDULE_STATUS_FILTERS = ["not_started", ...STUDENT_SCHEDULE_STATUSES];

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function idKey(id) {
    return id.toString();
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Returns the query value as a trimmed string, or null when it is absent or blank.
 * Throws a 400 for repeated or non-string values (e.g. `?major=CS&major=DMET`).
 */
function readParam(value, name) {
    if (value === undefined) {
        return null;
    }

    if (typeof value !== "string") {
        throw httpError(400, `${name} must be a single value.`);
    }

    const text = value.trim();
    return text === "" ? null : text;
}

function readEnumParam(value, name, allowed) {
    const text = readParam(value, name);
    if (text === null) {
        return null;
    }

    if (!allowed.includes(text)) {
        throw httpError(400, `${name} must be one of: ${allowed.join(", ")}.`);
    }

    return text;
}

/**
 * Req 51: `?q=` matches student ID, full name or GUC email, case-insensitive, anywhere
 * in the value.
 */
function buildSearchCondition(query) {
    const text = readParam(query.q, "q");
    if (text === null) {
        return null;
    }

    if (text.length > MAX_SEARCH_LENGTH) {
        throw httpError(400, `q must be at most ${MAX_SEARCH_LENGTH} characters.`);
    }

    const pattern = new RegExp(escapeRegex(text), "i");
    return { $or: [{ studentId: pattern }, { fullName: pattern }, { email: pattern }] };
}

/**
 * Req 52 filters that map straight onto student fields: advisor, major, advising reason.
 * Returns a list of conditions to AND together.
 */
function buildStudentConditions(query, currentUserId) {
    const conditions = [];

    const advisor = readParam(query.advisor, "advisor");
    if (advisor !== null) {
        // "me" is the "My assigned students" shortcut; "none" finds unassigned students.
        if (advisor === "me") {
            conditions.push({ advisor: currentUserId });
        } else if (advisor === "none") {
            conditions.push({ advisor: null });
        } else if (mongoose.isValidObjectId(advisor)) {
            conditions.push({ advisor });
        } else {
            throw httpError(400, 'advisor must be "me", "none" or a valid advisor id.');
        }
    }

    const major = readEnumParam(query.major, "major", MAJOR_FILTERS);
    if (major !== null) {
        conditions.push({ major: major === "none" ? null : major });
    }

    const reason = readEnumParam(query.reason, "reason", Object.keys(ADVISING_REASONS));
    if (reason !== null && ADVISING_REASONS[reason].condition) {
        conditions.push(ADVISING_REASONS[reason].condition);
    }

    return conditions;
}

function deriveAdvisingReasons(student, flags) {
    const reasons = [];
    if (student.academicStanding === "Probation") {
        reasons.push(ADVISING_REASONS.probation.label);
    }
    if (student.isTransfer) {
        reasons.push(ADVISING_REASONS.transfer.label);
    }
    if (!student.major) {
        reasons.push(ADVISING_REASONS.undeclared_major.label);
    }
    if (flags?.unattended) {
        reasons.push(ADVISING_REASONS.unattended.label);
    }
    if (flags?.failedSeason) {
        reasons.push(ADVISING_REASONS.failed_season.label);
    }
    return reasons;
}

/**
 * Builds one list row for an advising student from the student document, their
 * latest schedule and their pending override requests.
 */
function toListRow(student, schedule, pendingOverrides, flags, extraHoursRequests = []) {
    const { workflowStatus, blockingStep } = deriveWorkflowStatus({ schedule, pendingOverrides, extraHoursRequests });

    const updates = [student.updatedAt, schedule?.updatedAt, ...pendingOverrides.map((o) => o.updatedAt),
        ...extraHoursForSchedule(schedule, extraHoursRequests).map((request) => request.updatedAt)]
        .filter(Boolean)
        .map((date) => new Date(date).getTime());

    return {
        _id: student._id,
        studentId: student.studentId ?? null,
        fullName: student.fullName,
        email: student.email,
        major: student.major,
        currentSemester: student.currentSemester,
        isActive: student.isActive,
        advisor: student.advisor
            ? {
                  _id: student.advisor._id,
                  fullName: student.advisor.fullName,
                  email: student.advisor.email,
              }
            : null,
        advisingReasons: deriveAdvisingReasons(student, flags),
        scheduleStatus: deriveScheduleStatus(schedule),
        pendingRequestTypes: [...new Set(pendingOverrides.map((override) => override.type))],
        workflowStatus,
        blockingStep,
        lastUpdatedAt: new Date(Math.max(...updates)),
    };
}

// Req 53: any advisor in the advising system may open any advising student from the
// results. Returns the list row plus profile, schedule and pending-request details.
// Further sections (academic history, preferences, allowance, ...) are added by reqs 54-61.
export async function getAdvisingStudent(req, res, next) {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            throw httpError(404, "Advising student not found.");
        }

        const student = await Student.findOne({ _id: id, studentType: "advising" }).populate("advisor", "fullName email");
        if (!student) {
            throw httpError(404, "Advising student not found.");
        }

        const scheduleFilter = { student: student._id };
        if (req.query.academicTermId !== undefined) {
            if (typeof req.query.academicTermId !== "string" || !mongoose.isValidObjectId(req.query.academicTermId)) {
                throw httpError(400, "academicTermId must be a valid id.");
            }
            scheduleFilter.academicTerm = req.query.academicTermId;
        }

        const [schedule, pendingOverrides, extraHours] = await Promise.all([
            StudentSchedule.findOne(scheduleFilter).sort({ updatedAt: -1 }).populate("academicTerm", "academicYear season"),
            OverrideRequest.find({ student: student._id, status: "pending" })
                .populate("course", "canonicalCode title")
                .sort({ createdAt: -1 }),
            getExtraHoursByStudent([student._id]),
        ]);
        const [schedulingPreferences, transcriptFlags] = await Promise.all([
            getStudentSchedulingPreferenceSummary(
                student._id,
                req.query.academicTermId,
                schedule?.academicTerm
            ),
            transcriptFlagsForStudents([student._id]),
        ]);

        const row = toListRow(student, schedule, pendingOverrides, transcriptFlags.get(idKey(student._id)), extraHours.get(idKey(student._id)) ?? []);

        return res.status(200).json({
            student: {
                ...row,
                gpa: student.gpa,
                academicStanding: student.academicStanding,
                faculty: student.faculty,
                isTransfer: student.isTransfer,
                transferNote: student.transferNote ?? null,
                schedule: schedule
                    ? {
                          _id: schedule._id,
                          status: schedule.status,
                          academicTerm: schedule.academicTerm,
                          courseCount: new Set(schedule.entries.map((entry) => idKey(entry.offering))).size,
                          readyForReviewAt: schedule.readyForReviewAt,
                          updatedAt: schedule.updatedAt,
                      }
                    : null,
                schedulingPreferences,
                pendingRequests: pendingOverrides.map((override) => ({
                    _id: override._id,
                    type: override.type,
                    reason: override.reason,
                    course: override.course,
                    createdAt: override.createdAt,
                })),
            },
        });
    } catch (error) {
        return next(error);
    }
}

// Req 50: any advisor in the advising system may list ALL advising students,
// including students assigned to other advisors.
// Req 51: optional `?q=` searches student ID, full name or email.
// Req 52: optional filters, combinable with each other and with `q`:
//   advisor (me | none | <advisorId>), major (CS | DMET | none), reason (probation |
//   transfer | undeclared_major | unattended | failed_season), scheduleStatus, pendingRequestType.
export async function listAdvisingStudents(req, res, next) {
    try {
        const search = buildSearchCondition(req.query);
        const scheduleStatus = readEnumParam(req.query.scheduleStatus, "scheduleStatus", SCHEDULE_STATUS_FILTERS);
        const pendingRequestType = readEnumParam(req.query.pendingRequestType, "pendingRequestType", OVERRIDE_TYPES);
        const reason = readEnumParam(req.query.reason, "reason", Object.keys(ADVISING_REASONS));
        const conditions = buildStudentConditions(req.query, req.user._id);

        if (reason !== null && TRANSCRIPT_REASONS.has(reason)) {
            const matchingIds = await studentIdsForTranscriptReason(reason);
            conditions.push({ _id: { $in: matchingIds } });
        }

        if (search) {
            conditions.push(search);
        }

        const students = await Student.find({ studentType: "advising", ...(conditions.length ? { $and: conditions } : {}) })
            .populate("advisor", "fullName email")
            .sort({ studentId: 1 });

        const studentIds = students.map((student) => student._id);

        const [schedules, overrides, transcriptFlags, extraHours] = await Promise.all([
            StudentSchedule.find({ student: { $in: studentIds } }).sort({ updatedAt: -1 }),
            OverrideRequest.find({ student: { $in: studentIds }, status: "pending" }),
            transcriptFlagsForStudents(studentIds),
            getExtraHoursByStudent(studentIds),
        ]);

        // Schedules are sorted newest first, so the first one seen per student is the latest.
        const latestScheduleByStudent = new Map();
        for (const schedule of schedules) {
            const key = idKey(schedule.student);
            if (!latestScheduleByStudent.has(key)) {
                latestScheduleByStudent.set(key, schedule);
            }
        }

        const pendingByStudent = new Map();
        for (const override of overrides) {
            const key = idKey(override.student);
            if (!pendingByStudent.has(key)) {
                pendingByStudent.set(key, []);
            }
            pendingByStudent.get(key).push(override);
        }

        // Schedule status and pending-request type come from other collections, so they are
        // applied to the built rows rather than in the student query.
        const rows = students
            .map((student) =>
                toListRow(
                    student,
                    latestScheduleByStudent.get(idKey(student._id)) ?? null,
                    pendingByStudent.get(idKey(student._id)) ?? [],
                    transcriptFlags.get(idKey(student._id)),
                    extraHours.get(idKey(student._id)) ?? []
                )
            )
            .filter((row) => scheduleStatus === null || row.scheduleStatus === scheduleStatus)
            .filter((row) => pendingRequestType === null || row.pendingRequestTypes.includes(pendingRequestType));

        return res.status(200).json({ students: rows });
    } catch (error) {
        return next(error);
    }
}
