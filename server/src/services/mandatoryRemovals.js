import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import Course, { normalizeCourseCode } from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import MandatoryCourseRemovalRequest, {
    REMOVAL_REASON_CATEGORIES,
    REMOVAL_REASON_LABELS,
    REMOVAL_REQUEST_STATUSES,
} from "../models/MandatoryCourseRemovalRequest.js";
import StudentSchedule from "../models/StudentSchedule.js";
import User, { Advisor, Student } from "../models/User.js";
import { getMandatoryCourseDecisions, summarizeMandatoryContext } from "./mandatoryCourses.js";
import { notifyUser } from "../utils/notifyUser.js";

const CAIRO_DAY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});

export function httpError(statusCode, message) {
    return Object.assign(new Error(message), { statusCode });
}

function localCairoDay(time) {
    const parts = Object.fromEntries(
        CAIRO_DAY_FORMATTER.formatToParts(new Date(time)).map(({ type, value }) => [type, value])
    );
    return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Earliest instant on the named Africa/Cairo calendar date, matching the
 * inclusive day-boundary convention in extraHoursFinancials.js.
 */
export function cairoDayStart(day) {
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        throw httpError(400, "Dates must use YYYY-MM-DD.");
    }
    const utc = Date.parse(`${day}T00:00:00.000Z`);
    const year = Number(day.slice(0, 4));
    if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== day || year < 1900 || year > 9999) {
        throw httpError(400, "Use a real calendar date between years 1900 and 9999.");
    }
    let low = utc - 36 * 3600000;
    let high = utc + 36 * 3600000;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (localCairoDay(middle) < day) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }
    return new Date(low);
}

function nextCalendarDayStart(day) {
    cairoDayStart(day);
    if (day === "9999-12-31") {
        throw httpError(400, "End date must be before 9999-12-31.");
    }
    const next = new Date(Date.parse(`${day}T00:00:00.000Z`) + 86400000).toISOString().slice(0, 10);
    return cairoDayStart(next);
}

const ID_LABELS = {
    studentId: "student",
    academicTermId: "academic term",
    academicTerm: "academic term",
    courseId: "course",
    advisor: "advisor",
};

function requireObjectId(value, label) {
    if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
        throw httpError(400, `The selected ${ID_LABELS[label] ?? "record"} is not valid.`);
    }
    return value;
}

function termLabel(term) {
    return `${term.season} ${term.academicYear}`;
}

function advisingDeadlinePassed(term) {
    return Date.now() > new Date(term.advisingDeadline).getTime();
}

function isAssignedAdvisor(student, viewer) {
    return Boolean(
        viewer?.permissionRole === "advisor"
        && viewer.inAdvisingSystem
        && student?.advisor
        && student.advisor.equals(viewer._id)
    );
}

export function evaluateReasonEligibility({ completedCreditHours, failedCoursesCount }) {
    return {
        first_makeup: {
            eligible: true,
            reason: null,
        },
        second_makeup: failedCoursesCount >= 1 && failedCoursesCount <= 2
            ? { eligible: true, reason: null }
            : {
                eligible: false,
                reason: `A second makeup is only available when the student has 1 or 2 failed courses. This student currently has ${failedCoursesCount} failed ${failedCoursesCount === 1 ? "course" : "courses"}.`,
            },
        deferral_over_157: completedCreditHours > 157
            ? { eligible: true, reason: null }
            : {
                eligible: false,
                reason: `Deferral based on completed hours requires more than 157 completed credit hours. This student currently has ${completedCreditHours} completed credit ${completedCreditHours === 1 ? "hour" : "hours"}.`,
            },
        deferral_restricted_pair: {
            eligible: true,
            reason: null,
        },
    };
}

function personView(user, fallbackName = null, fallbackEmail = null) {
    if (!user && !fallbackName && !fallbackEmail) {
        return null;
    }
    return {
        id: user?._id ?? user ?? null,
        fullName: user?.fullName ?? fallbackName ?? null,
        email: user?.email ?? fallbackEmail ?? null,
    };
}

export async function serializeMandatoryRemovalRequest(request, viewer = null) {
    await request.populate([
        { path: "student", select: "fullName studentId email major currentSemester gpa academicStanding isActive" },
        { path: "advisor", select: "fullName email" },
        { path: "academicTerm", select: "academicYear season advisingDeadline" },
        { path: "course", select: "canonicalCode title creditHours" },
        { path: "coordinatorDecision.decidedBy", select: "fullName email" },
    ]);

    const studentDoc = request.student && typeof request.student === "object" && "fullName" in request.student
        ? request.student
        : null;
    const advisorDoc = request.advisor && typeof request.advisor === "object" && "fullName" in request.advisor
        ? request.advisor
        : null;
    const termDoc = request.academicTerm && typeof request.academicTerm === "object" && "season" in request.academicTerm
        ? request.academicTerm
        : null;
    const courseDoc = request.course && typeof request.course === "object" && "canonicalCode" in request.course
        ? request.course
        : null;
    const decidedByDoc = request.coordinatorDecision?.decidedBy
        && typeof request.coordinatorDecision.decidedBy === "object"
        && "fullName" in request.coordinatorDecision.decidedBy
        ? request.coordinatorDecision.decidedBy
        : null;

    return {
        id: request._id,
        version: request.__v,
        status: request.status,
        canDecide: Boolean(viewer && viewer.permissionRole === "coordinator" && request.status === "pending"),
        student: {
            id: studentDoc?._id ?? request.student,
            fullName: studentDoc?.fullName ?? "Student",
            studentId: studentDoc?.studentId ?? request.studentIdNumber ?? null,
            email: studentDoc?.email ?? null,
            major: studentDoc?.major ?? null,
            currentSemester: studentDoc?.currentSemester ?? null,
            gpa: studentDoc?.gpa ?? null,
            academicStanding: studentDoc?.academicStanding ?? null,
            isActive: studentDoc?.isActive ?? null,
        },
        advisor: personView(advisorDoc, request.advisorName, request.advisorEmail),
        academicTerm: termDoc
            ? {
                id: termDoc._id,
                academicYear: termDoc.academicYear,
                season: termDoc.season,
                advisingDeadline: termDoc.advisingDeadline,
            }
            : { id: request.academicTerm, academicYear: null, season: null, advisingDeadline: null },
        course: {
            id: courseDoc?._id ?? request.course,
            canonicalCode: courseDoc?.canonicalCode ?? request.courseCode,
            title: courseDoc?.title ?? request.courseTitle,
            creditHours: courseDoc?.creditHours ?? request.courseCreditHours,
        },
        mandatoryBasis: request.mandatoryBasis,
        reasonCategory: request.reasonCategory,
        reasonCategoryLabel: REMOVAL_REASON_LABELS[request.reasonCategory] ?? request.reasonCategory,
        reason: request.reason,
        eligibilitySnapshot: request.eligibilitySnapshot,
        coordinatorDecision: {
            decision: request.coordinatorDecision?.decision ?? null,
            responseNote: request.coordinatorDecision?.responseNote ?? null,
            decidedAt: request.coordinatorDecision?.decidedAt ?? null,
            decidedBy: personView(decidedByDoc),
        },
        createdAt: request.createdAt,
        updatedAt: request.updatedAt,
    };
}

export async function getStudentMandatoryContext(viewer, studentId, academicTermId) {
    if (typeof studentId !== "string" || !mongoose.isValidObjectId(studentId)) {
        throw httpError(404, "Advising student not found.");
    }
    const student = await Student.findById(studentId);
    if (!student) {
        throw httpError(404, "Advising student not found.");
    }
    if (student.studentType !== "advising") {
        if (viewer.permissionRole === "advisor") {
            throw httpError(404, "Advising student not found.");
        }
        throw httpError(400, "Mandatory course removal requests apply only to advising students.");
    }

    if (academicTermId !== undefined && academicTermId !== "") {
        requireObjectId(academicTermId, "academicTermId");
    }

    const [terms, rawRequests, selectedTerm] = await Promise.all([
        AcademicTerm.find({}, "academicYear season advisingDeadline termStartDate").sort({ termStartDate: -1 }),
        MandatoryCourseRemovalRequest.find({ student: student._id }).sort({ createdAt: -1, _id: -1 }),
        academicTermId ? AcademicTerm.findById(academicTermId) : null,
    ]);

    if (academicTermId && !selectedTerm) {
        throw httpError(404, "Academic term not found.");
    }

    const termViews = terms.map((term) => ({
        _id: term._id,
        academicYear: term.academicYear,
        season: term.season,
        advisingDeadline: term.advisingDeadline,
        isOpen: !advisingDeadlinePassed(term),
    }));

    const requests = await Promise.all(
        rawRequests.map((reqDoc) => serializeMandatoryRemovalRequest(reqDoc, viewer))
    );
    const isStudentAssignedAdvisor = isAssignedAdvisor(student, viewer);

    if (!selectedTerm) {
        return {
            terms: termViews,
            selectedTerm: null,
            isAssignedAdvisor: isStudentAssignedAdvisor,
            summary: null,
            reasonEligibility: null,
            mandatoryCourses: [],
            requests,
        };
    }

    const [decisions, publishedOfferings] = await Promise.all([
        getMandatoryCourseDecisions(student._id, selectedTerm),
        CourseOffering.find({ academicTerm: selectedTerm._id, isPublished: true }).select("course"),
    ]);

    const summary = summarizeMandatoryContext(decisions);
    const reasonEligibility = evaluateReasonEligibility(summary);
    const offeredCourseIds = new Set(publishedOfferings.map((item) => String(item.course)));
    const deadlinePassed = advisingDeadlinePassed(selectedTerm);
    const isAdvisorInSystem = viewer.permissionRole === "advisor" && Boolean(viewer.inAdvisingSystem);

    const mandatoryCourses = [];
    for (const [courseId, decision] of decisions) {
        if (!decision.isMandatory) {
            continue;
        }
        const termRequests = requests.filter(
            (reqItem) => String(reqItem.course.id) === courseId && String(reqItem.academicTerm.id) === String(selectedTerm._id)
        );
        const pendingRequest = termRequests.find((reqItem) => reqItem.status === "pending") ?? null;
        const latestRequest = termRequests[0] ?? null;

        let canRequestRemoval = false;
        let requestBlockedReason = null;
        if (!isAdvisorInSystem) {
            requestBlockedReason = "Only an advisor in the advising system can submit removal requests.";
        } else if (!isStudentAssignedAdvisor) {
            requestBlockedReason = "Only the advisor assigned to this student can submit removal requests.";
        } else if (!student.isActive) {
            requestBlockedReason = "This student's account is deactivated, so removal requests can't be submitted.";
        } else if (deadlinePassed) {
            requestBlockedReason = `The advising deadline for ${termLabel(selectedTerm)} has passed, so removal requests can't be submitted.`;
        } else if (pendingRequest) {
            requestBlockedReason = "A removal request for this course and term is already pending coordinator review.";
        } else {
            canRequestRemoval = true;
        }

        mandatoryCourses.push({
            courseId,
            canonicalCode: decision.canonicalCode,
            title: decision.title,
            creditHours: decision.creditHours,
            basis: decision.basis,
            grade: decision.grade,
            sourceTerm: decision.sourceTerm,
            isOfferedInTerm: offeredCourseIds.has(courseId),
            pendingRequestId: pendingRequest ? pendingRequest.id : null,
            latestRequest,
            canRequestRemoval,
            requestBlockedReason,
        });
    }

    mandatoryCourses.sort((left, right) => (left.canonicalCode ?? "").localeCompare(right.canonicalCode ?? ""));

    return {
        terms: termViews,
        selectedTerm: {
            _id: selectedTerm._id,
            academicYear: selectedTerm.academicYear,
            season: selectedTerm.season,
            advisingDeadline: selectedTerm.advisingDeadline,
            isOpen: !deadlinePassed,
        },
        isAssignedAdvisor: isStudentAssignedAdvisor,
        summary,
        reasonEligibility,
        mandatoryCourses,
        requests,
    };
}

export async function submitMandatoryRemovalRequest(viewer, body) {
    if (viewer.permissionRole !== "advisor" || !viewer.inAdvisingSystem) {
        throw httpError(403, "Only an advisor in the advising system can submit mandatory-course removal requests.");
    }

    const studentId = requireObjectId(body?.studentId, "studentId");
    const academicTermId = requireObjectId(body?.academicTermId, "academicTermId");
    const courseId = requireObjectId(body?.courseId, "courseId");

    if (typeof body?.reasonCategory !== "string" || !REMOVAL_REASON_CATEGORIES.includes(body.reasonCategory)) {
        throw httpError(400, "Choose a valid mandatory-course removal case.");
    }
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (!reason || reason.length > 1000) {
        throw httpError(400, "An explanation of 1 to 1000 characters is required.");
    }

    const [student, academicTerm, course] = await Promise.all([
        Student.findById(studentId),
        AcademicTerm.findById(academicTermId),
        Course.findById(courseId),
    ]);

    if (!student || student.studentType !== "advising") {
        throw httpError(404, "Advising student not found.");
    }
    if (!isAssignedAdvisor(student, viewer)) {
        throw httpError(403, "Only the advisor assigned to this student can submit mandatory-course removal requests.");
    }
    if (!student.isActive) {
        throw httpError(409, "This student's account is deactivated, so removal requests can't be submitted.");
    }
    if (!academicTerm) {
        throw httpError(404, "Academic term not found.");
    }
    if (advisingDeadlinePassed(academicTerm)) {
        throw httpError(
            409,
            `The advising deadline for ${termLabel(academicTerm)} has passed, so removal requests can't be submitted.`
        );
    }
    if (!course) {
        throw httpError(404, "Course not found.");
    }

    const decisions = await getMandatoryCourseDecisions(student._id, academicTerm);
    const decision = decisions.get(String(course._id));
    if (!decision) {
        throw httpError(409, `${course.canonicalCode} is not a mandatory course for this student in ${termLabel(academicTerm)}.`);
    }
    if (decision.approvedRemovalId) {
        throw httpError(
            409,
            `${course.canonicalCode} already has an approved mandatory-course removal for ${termLabel(academicTerm)}.`
        );
    }
    if (!decision.isMandatory) {
        throw httpError(409, `${course.canonicalCode} is not a mandatory course for this student in ${termLabel(academicTerm)}.`);
    }

    const summary = summarizeMandatoryContext(decisions);
    const eligibility = evaluateReasonEligibility(summary);
    const caseCheck = eligibility[body.reasonCategory];
    if (!caseCheck?.eligible) {
        throw httpError(409, caseCheck?.reason || "This removal case is not eligible for the student.");
    }

    await MandatoryCourseRemovalRequest.init();

    try {
        const requestDetails = {
            student: student._id,
            advisor: viewer._id,
            academicTerm: academicTerm._id,
            course: course._id,
            studentIdNumber: student.studentId ?? null,
            courseCode: course.canonicalCode,
            courseTitle: course.title,
            courseCreditHours: course.creditHours,
            advisorName: viewer.fullName,
            advisorEmail: viewer.email,
            mandatoryBasis: decision.basis,
            reasonCategory: body.reasonCategory,
            reason,
            eligibilitySnapshot: {
                completedCreditHours: summary.completedCreditHours,
                failedCoursesCount: summary.failedCoursesCount,
                unattendedCoursesCount: summary.unattendedCoursesCount,
                checkedAt: new Date(),
            },
            status: "pending",
        };
        const dbSession = await mongoose.startSession();
        let created;
        try {
            await dbSession.withTransaction(async () => {
                const schedule = await StudentSchedule.findOne({
                    student: student._id,
                    academicTerm: academicTerm._id,
                    scheduleType: "advising",
                }).session(dbSession);
                if (schedule?.status === "processed") {
                    throw httpError(409, "This schedule has already been processed, so a mandatory-course removal request can't be submitted.");
                }
                if (schedule) {
                    const guard = await StudentSchedule.updateOne(
                        { _id: schedule._id, status: schedule.status, __v: schedule.__v ?? 0 },
                        { $inc: { __v: 1 } },
                        { session: dbSession, timestamps: false }
                    );
                    if (guard.modifiedCount !== 1) {
                        throw httpError(409, "The schedule changed while this removal request was being submitted. Reload and try again.");
                    }
                }
                [created] = await MandatoryCourseRemovalRequest.create([requestDetails], { session: dbSession });
            });
        } catch (error) {
            if (isTransactionUnsupported(error)) {
                throw httpError(503, "Removal requests can't be submitted atomically because the database doesn't support transactions. Nothing was saved.");
            }
            throw error;
        } finally {
            await dbSession.endSession();
        }
        return created;
    } catch (error) {
        if (error.code === 11000) {
            throw httpError(
                409,
                `A removal request for ${course.canonicalCode} in ${termLabel(academicTerm)} is already pending coordinator review.`
            );
        }
        throw error;
    }
}

/**
 * Post-save Req 120 coordinator notification. Never throws or rolls back a saved request.
 */
export async function notifyRemovalSubmitted(request, actor) {
    try {
        const [coordinators, student, term] = await Promise.all([
            User.find({ role: "coordinator", isActive: true }),
            Student.findById(request.student).select("fullName studentId"),
            AcademicTerm.findById(request.academicTerm).select("academicYear season"),
        ]);
        const who = student
            ? `${student.fullName}${student.studentId ? ` (${student.studentId})` : ""}`
            : (request.studentIdNumber || "a student");
        const termText = term ? termLabel(term) : "the selected term";
        const reasonLabel = REMOVAL_REASON_LABELS[request.reasonCategory] ?? request.reasonCategory;

        const results = await Promise.allSettled(
            coordinators.map((coordinator) =>
                notifyUser(coordinator, {
                    type: "mandatory_removal_submitted",
                    title: `Mandatory-course removal request for ${request.courseCode}`,
                    message:
                        `${actor.fullName} (${actor.email}) requested the removal of mandatory course ` +
                        `${request.courseCode} (${request.courseTitle}) for ${who} in ${termText} (${reasonLabel}). ` +
                        "It is waiting for a coordinator's decision.",
                    sender: actor,
                    relatedResource: "MandatoryCourseRemovalRequest",
                    relatedResourceId: request._id,
                })
            )
        );
        return results.some(
            (result) => result.status === "rejected" || !result.value?.emailSent || !result.value?.notificationCreated
        );
    } catch (error) {
        console.error("[mandatory-removal notifications]", error.message);
        return true;
    }
}

function readScalar(query, name) {
    const value = query[name];
    if (value === undefined || value === "") {
        return null;
    }
    if (typeof value !== "string" || value.length > 100) {
        throw httpError(400, "A search or filter value is not valid. Clear the filters and try again.");
    }
    return value.trim() || null;
}

function readWholeNumber(query, name, fallback, maximum) {
    const value = readScalar(query, name);
    if (value === null) {
        return fallback;
    }
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1 || Number(value) > maximum) {
        const label = name === "page" ? "page number" : "page size";
        throw httpError(400, `The ${label} must be a whole number from 1 to ${maximum}.`);
    }
    return Number(value);
}

export async function listMandatoryRemovalRequests(query, viewer = null) {
    const page = readWholeNumber(query, "page", 1, 100000);
    const limit = readWholeNumber(query, "limit", 25, 100);
    const status = readScalar(query, "status");
    if (status && !REMOVAL_REQUEST_STATUSES.includes(status)) {
        throw httpError(400, "Unknown removal request status.");
    }

    const advisor = readScalar(query, "advisor");
    const academicTerm = readScalar(query, "academicTerm");
    if (advisor) {
        requireObjectId(advisor, "advisor");
    }
    if (academicTerm) {
        requireObjectId(academicTerm, "academicTerm");
    }

    const submittedDate = readScalar(query, "submittedDate");
    const submittedFrom = readScalar(query, "submittedFrom");
    const submittedTo = readScalar(query, "submittedTo");

    if (submittedDate && (submittedFrom || submittedTo)) {
        throw httpError(400, "Use either a single submission date or a date range, not both.");
    }

    const filter = {};
    if (status) {
        filter.status = status;
    }
    // Aggregation $match does not auto-cast strings to ObjectId.
    if (advisor) {
        filter.advisor = new mongoose.Types.ObjectId(advisor);
    }
    if (academicTerm) {
        filter.academicTerm = new mongoose.Types.ObjectId(academicTerm);
    }

    if (submittedDate) {
        filter.createdAt = {
            $gte: cairoDayStart(submittedDate),
            $lt: nextCalendarDayStart(submittedDate),
        };
    } else if (submittedFrom || submittedTo) {
        if (submittedFrom && submittedTo && submittedFrom > submittedTo) {
            throw httpError(400, "Start date must be on or before end date.");
        }
        const createdAt = {};
        if (submittedFrom) {
            createdAt.$gte = cairoDayStart(submittedFrom);
        }
        if (submittedTo) {
            createdAt.$lt = nextCalendarDayStart(submittedTo);
        }
        filter.createdAt = createdAt;
    }

    const q = readScalar(query, "q");
    if (q) {
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(escaped, "i");
        const normalizedCode = normalizeCourseCode(q);
        const partialCodeMatch = q.match(/^([a-zA-Z]{2,5})\s*(\d{1,4})$/);
        const flexCodeRe = partialCodeMatch
            ? new RegExp(`^${partialCodeMatch[1]}\\s*${partialCodeMatch[2]}`, "i")
            : null;

        const liveCourseOr = [
            { canonicalCode: re },
            ...(normalizedCode ? [{ canonicalCode: normalizedCode }] : []),
            ...(flexCodeRe ? [{ canonicalCode: flexCodeRe }] : []),
        ];

        const [matchingStudents, matchingCourses, matchingAdvisors] = await Promise.all([
            Student.find({ studentId: re }).select("_id"),
            Course.find({ $or: liveCourseOr }).select("_id"),
            Advisor.find({ $or: [{ fullName: re }, { email: re }] }).select("_id"),
        ]);

        const searchOr = [
            { studentIdNumber: re },
            { courseCode: re },
            ...(normalizedCode ? [{ courseCode: normalizedCode }] : []),
            ...(flexCodeRe ? [{ courseCode: flexCodeRe }] : []),
            { advisorName: re },
            { advisorEmail: re },
        ];
        if (matchingStudents.length > 0) {
            searchOr.push({ student: { $in: matchingStudents.map((item) => item._id) } });
        }
        if (matchingCourses.length > 0) {
            searchOr.push({ course: { $in: matchingCourses.map((item) => item._id) } });
        }
        if (matchingAdvisors.length > 0) {
            searchOr.push({ advisor: { $in: matchingAdvisors.map((item) => item._id) } });
        }

        filter.$or = searchOr;
    }

    const [rows, total, pending] = await Promise.all([
        MandatoryCourseRemovalRequest.aggregate([
            { $match: filter },
            { $addFields: { waitingOrder: { $cond: [{ $eq: ["$status", "pending"] }, 0, 1] } } },
            { $sort: { waitingOrder: 1, createdAt: -1, _id: -1 } },
            { $skip: (page - 1) * limit },
            { $limit: limit },
            { $project: { waitingOrder: 0 } },
        ]).then((docs) => docs.map((doc) => MandatoryCourseRemovalRequest.hydrate(doc))),
        MandatoryCourseRemovalRequest.countDocuments(filter),
        MandatoryCourseRemovalRequest.countDocuments({ ...filter, status: "pending" }),
    ]);

    const records = await Promise.all(rows.map((doc) => serializeMandatoryRemovalRequest(doc, viewer)));
    return {
        records,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
        counts: { total, pending },
        dateTimeZone: "Africa/Cairo",
    };
}

export async function findMandatoryRemovalRequest(id) {
    if (typeof id !== "string" || !mongoose.isValidObjectId(id)) {
        throw httpError(404, "Mandatory-course removal request not found.");
    }
    const request = await MandatoryCourseRemovalRequest.findById(id);
    if (!request) {
        throw httpError(404, "Mandatory-course removal request not found.");
    }
    return request;
}

function isTransactionUnsupported(error) {
    return error?.code === 20
        || error?.codeName === "IllegalOperation"
        || /Transaction numbers are only allowed/i.test(error?.message ?? "");
}

/**
 * Req 69: Coordinator approves or rejects a pending mandatory-course removal request
 * with a required response note. Approval removes the course from the mandatory list
 * and atomically pulls matching offerings and reserved slots from any unprocessed draft.
 */
export async function decideMandatoryRemovalRequest(viewer, id, body) {
    if (viewer.permissionRole !== "coordinator") {
        throw httpError(403, "Only coordinators can decide mandatory-course removal requests.");
    }
    if (typeof id !== "string" || !mongoose.isValidObjectId(id)) {
        throw httpError(404, "Mandatory-course removal request not found.");
    }

    const action = body?.action;
    if (!["approve", "reject"].includes(action)) {
        throw httpError(400, "Decision action must be approve or reject.");
    }

    const responseNote = typeof body?.responseNote === "string" ? body.responseNote.trim() : "";
    if (!responseNote || responseNote.length > 1000) {
        throw httpError(400, "A response note of 1 to 1000 characters is required.");
    }

    const version = body?.version;
    if (version !== undefined && (!Number.isSafeInteger(version) || version < 0)) {
        throw httpError(400, "The request version is invalid. Reload the page and try again.");
    }

    const dbSession = await mongoose.startSession();
    let outcome = null;

    try {
        await dbSession.withTransaction(async () => {
            const request = await MandatoryCourseRemovalRequest.findById(id).session(dbSession);
            if (!request) {
                throw httpError(404, "Mandatory-course removal request not found.");
            }
            if (request.status !== "pending") {
                throw httpError(409, "This mandatory-course removal request has already received a final decision.");
            }
            if (version !== undefined && request.__v !== version) {
                throw httpError(409, "This request changed before your decision was saved. Reload it before continuing.");
            }

            const nextStatus = action === "approve" ? "approved" : "rejected";
            request.status = nextStatus;
            request.coordinatorDecision = {
                decidedBy: viewer._id,
                decision: nextStatus,
                responseNote,
                decidedAt: new Date(),
            };
            await request.save({ session: dbSession });

            let removedFromDraft = false;
            let releasedSeatsCount = 0;

            if (action === "approve") {
                const offerings = await CourseOffering.find({
                    course: request.course,
                    academicTerm: request.academicTerm,
                })
                    .select("_id")
                    .session(dbSession);
                const offeringIds = offerings.map((item) => item._id);

                if (offeringIds.length > 0) {
                    const draft = await StudentSchedule.findOne({
                        student: request.student,
                        academicTerm: request.academicTerm,
                        scheduleType: "advising",
                        status: "draft",
                    }).session(dbSession);

                    if (draft) {
                        const offeringIdSet = new Set(offeringIds.map((oid) => String(oid)));
                        const hasSelected = (draft.selectedCourses ?? []).some((oid) => offeringIdSet.has(String(oid)));
                        const matchingEntries = (draft.entries ?? []).filter((entry) =>
                            offeringIdSet.has(String(entry.offering))
                        );

                        if (hasSelected || matchingEntries.length > 0) {
                            for (const entry of matchingEntries) {
                                const slotIds = [entry.lectureSlot, entry.tutorialSlot, entry.labSlot].filter(Boolean);
                                for (const slotId of slotIds) {
                                    const releaseResult = await CourseOffering.updateOne(
                                        {
                                            _id: entry.offering,
                                            slots: { $elemMatch: { _id: slotId, assignedCount: { $gt: 0 } } },
                                        },
                                        { $inc: { "slots.$.assignedCount": -1 } },
                                        { session: dbSession }
                                    );
                                    releasedSeatsCount += releaseResult.modifiedCount ?? 0;
                                }
                            }

                            const pullResult = await StudentSchedule.updateOne(
                                { _id: draft._id, status: "draft" },
                                {
                                    $pull: {
                                        selectedCourses: { $in: offeringIds },
                                        entries: { offering: { $in: offeringIds } },
                                    },
                                    $set: { updatedBy: viewer._id },
                                    $inc: { __v: 1 },
                                },
                                { session: dbSession }
                            );
                            if ((pullResult.modifiedCount ?? 0) === 0) {
                                throw httpError(
                                    409,
                                    "The student's draft schedule changed during approval. Reload and try again."
                                );
                            }
                            removedFromDraft = true;
                        }
                    }
                }
            }

            outcome = { request, removedFromDraft, releasedSeatsCount };
        });
    } catch (error) {
        if (isTransactionUnsupported(error)) {
            throw httpError(
                503,
                "This database configuration does not support atomic removal decisions. Enable a MongoDB replica set before deciding requests."
            );
        }
        if (error?.name === "VersionError") {
            throw httpError(409, "This request changed before your decision was saved. Reload it before continuing.");
        }
        throw error;
    } finally {
        await dbSession.endSession();
    }

    return outcome;
}

/**
 * Post-save Req 69/120 notification to the submitting advisor. Never throws or rolls back.
 */
export async function notifyRemovalDecided(request, actor, { removedFromDraft = false } = {}) {
    try {
        const advisorId = request.advisor?._id ?? request.advisor;
        const [advisor, student, term] = await Promise.all([
            Advisor.findOne({ _id: advisorId, isActive: true }),
            Student.findById(request.student).select("fullName studentId"),
            AcademicTerm.findById(request.academicTerm).select("academicYear season"),
        ]);

        if (!advisor) {
            return true;
        }

        const who = student
            ? `${student.fullName}${student.studentId ? ` (${student.studentId})` : ""}`
            : (request.studentIdNumber || "a student");
        const termText = term ? termLabel(term) : "the selected term";
        const approved = request.status === "approved";

        const result = await notifyUser(advisor, {
            type: approved ? "mandatory_removal_approved" : "mandatory_removal_rejected",
            title: `Mandatory-course removal request ${approved ? "approved" : "rejected"}: ${request.courseCode}`,
            message: approved
                ? `${actor.fullName} approved the removal of mandatory course ${request.courseCode} (${request.courseTitle}) `
                    + `for ${who} in ${termText}.`
                    + (removedFromDraft ? " It was also removed from the student's unprocessed draft schedule." : "")
                    + ` Note: ${request.coordinatorDecision?.responseNote ?? ""}`
                : `${actor.fullName} rejected the removal of mandatory course ${request.courseCode} (${request.courseTitle}) `
                    + `for ${who} in ${termText}; it remains mandatory. `
                    + `Note: ${request.coordinatorDecision?.responseNote ?? ""}`,
            sender: actor,
            relatedResource: "MandatoryCourseRemovalRequest",
            relatedResourceId: request._id,
        });

        return !result?.emailSent || !result?.notificationCreated;
    } catch (error) {
        console.error("[mandatory-removal decision notification]", error.message);
        return true;
    }
}
