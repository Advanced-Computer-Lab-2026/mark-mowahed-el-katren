import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import ExitExamRequest from "../models/ExitExamRequest.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import Transcript from "../models/Transcript.js";
import { Student } from "../models/User.js";
import { getAdvisingAllowance } from "./advisingAllowance.js";
import { buildAcademicHistory } from "./academicHistory.js";
import { latestOutcomeByCourse } from "./academicOutcomes.js";

const ONE_YEAR_MS = 366 * 24 * 60 * 60 * 1000;
const ACTIVE_EXTRA_HOURS_STATUSES = ["paid", "deferred"];

export function graduationError(statusCode, message, code = null) {
    return Object.assign(new Error(message), { statusCode, ...(code ? { code } : {}) });
}

function idKey(value) {
    return String(value?._id ?? value ?? "");
}

function courseOpenToStudent(course, student) {
    if (!student.major) return course.majorScope === "BOTH";
    return course.majorScope === "BOTH" || course.majorScope === student.major;
}

function termView(term) {
    return {
        _id: term._id,
        academicYear: term.academicYear,
        season: term.season,
        termStartDate: term.termStartDate,
        termEndDate: term.termEndDate,
    };
}

function courseView(course) {
    return {
        _id: course._id,
        canonicalCode: course.canonicalCode,
        title: course.title,
        creditHours: course.creditHours,
        prerequisites: course.prerequisites,
        offeringSeason: course.offeringSeason,
        recommendedSemester: course.recommendedSemester,
    };
}

export async function findAdvisingStudent(studentId) {
    if (!mongoose.isValidObjectId(studentId)) {
        throw graduationError(404, "Advising student not found.");
    }
    const student = await Student.findOne({ _id: studentId, studentType: "advising", isActive: true });
    if (!student) throw graduationError(404, "Active advising student not found.");
    return student;
}

export async function getNextPlanningTerms(now = new Date()) {
    const latestEnd = new Date(now.getTime() + ONE_YEAR_MS);
    const futureTerms = await AcademicTerm.find({
        termStartDate: { $gt: now },
        termEndDate: { $lte: latestEnd },
    }).sort({ termStartDate: 1, _id: 1 });

    const firstBySeason = new Map();
    for (const term of futureTerms) {
        if (!firstBySeason.has(term.season)) firstBySeason.set(term.season, term);
    }
    return [...firstBySeason.values()].sort((left, right) => left.termStartDate - right.termStartDate);
}

async function loadRemainingCourses(student) {
    const history = await buildAcademicHistory(student, { includeMandatoryCandidates: true });
    const remainingIds = history.remaining.map((course) => course.courseId);
    const courses = await Course.find({ _id: { $in: remainingIds }, isActive: true });
    const byId = new Map(courses.map((course) => [idKey(course), course]));
    const ordered = remainingIds.map((courseId) => byId.get(idKey(courseId))).filter(Boolean);
    return {
        history,
        courses: ordered,
        completedCodes: new Set(history.completed.map((course) => course.canonicalCode)),
        currentCodes: new Set(history.current.map((course) => course.canonicalCode)),
    };
}

async function latestOutcomeMap(studentId) {
    const transcripts = await Transcript.find({ student: studentId })
        .populate("academicTerm", "academicYear season")
        .populate("entries.course", "canonicalCode");
    return latestOutcomeByCourse(transcripts);
}

export async function getExitExamRequestCandidate(studentId) {
    const student = await findAdvisingStudent(studentId);
    const [{ courses }, outcomes] = await Promise.all([
        loadRemainingCourses(student),
        latestOutcomeMap(student._id),
    ]);
    const failedCourses = courses.filter((course) => outcomes.get(idKey(course))?.entry.outcome === "failed");
    return {
        student,
        failedCourseCount: failedCourses.length,
        course: failedCourses.length === 1 ? failedCourses[0] : null,
    };
}

export async function getGraduationPlanningOptions(studentId) {
    const student = await findAdvisingStudent(studentId);
    const [{ courses }, terms, exitExamRequests, outcomes] = await Promise.all([
        loadRemainingCourses(student),
        getNextPlanningTerms(),
        ExitExamRequest.find({ student: student._id, status: "approved" })
            .sort({ decidedAt: -1, _id: -1 })
            .select("course courseCode courseTitle status responseNote decidedAt"),
        latestOutcomeMap(student._id),
    ]);
    const allowance = getAdvisingAllowance(student);
    const remainingIds = new Set(courses.map((course) => idKey(course)));
    const failedRemainingIds = [...outcomes.entries()]
        .filter(([courseId, value]) => remainingIds.has(courseId) && value.entry.outcome === "failed")
        .map(([courseId]) => courseId);
    const usableExitExamRequests = failedRemainingIds.length === 1
        ? exitExamRequests.filter((request) => idKey(request.course) === failedRemainingIds[0])
        : [];

    return {
        student: {
            _id: student._id,
            studentId: student.studentId,
            fullName: student.fullName,
            email: student.email,
            major: student.major,
            currentSemester: student.currentSemester,
            academicStanding: student.academicStanding,
        },
        remainingCourses: courses.map(courseView),
        planningTerms: terms.map(termView),
        approvedExitExamRequests: usableExitExamRequests.map((request) => ({
            _id: request._id,
            course: request.course,
            courseCode: request.courseCode,
            courseTitle: request.courseTitle,
            responseNote: request.responseNote,
            decidedAt: request.decidedAt,
        })),
        standardCreditHourLimit: allowance.standardAllowance,
    };
}

export async function buildDraftEntries(student, assignments) {
    const [{ courses }, terms] = await Promise.all([
        loadRemainingCourses(student),
        getNextPlanningTerms(),
    ]);
    const coursesById = new Map(courses.map((course) => [idKey(course), course]));
    const termsById = new Map(terms.map((term) => [idKey(term), term]));
    const seenCourses = new Set();
    const entries = [];

    for (const assignment of assignments) {
        const course = coursesById.get(assignment.courseId);
        if (!course || !courseOpenToStudent(course, student)) {
            throw graduationError(400, "A selected course is not currently remaining for this student.");
        }
        if (seenCourses.has(assignment.courseId)) {
            throw graduationError(400, `${course.canonicalCode} can be assigned only once.`);
        }
        seenCourses.add(assignment.courseId);

        const term = termsById.get(assignment.academicTermId);
        if (!term) {
            throw graduationError(400, `${course.canonicalCode} must use one of the next available Winter, Spring or Summer terms.`);
        }
        if (course.offeringSeason !== "Any" && course.offeringSeason !== term.season) {
            throw graduationError(400, `${course.canonicalCode} is offered in ${course.offeringSeason}, not ${term.season}.`);
        }

        entries.push({
            course: course._id,
            canonicalCode: course.canonicalCode,
            title: course.title,
            creditHours: course.creditHours,
            academicTerm: term._id,
            academicYear: term.academicYear,
            season: term.season,
            termStartDate: term.termStartDate,
        });
    }

    return entries.sort((left, right) =>
        left.termStartDate - right.termStartDate
        || left.canonicalCode.localeCompare(right.canonicalCode)
    );
}

export async function validateExitExamSelection(studentId, requestId) {
    if (!requestId) return null;
    const request = await ExitExamRequest.findOne({
        _id: requestId,
        student: studentId,
        status: "approved",
    });
    if (!request) {
        throw graduationError(400, "The selected exit-exam approval is not available for this student.");
    }
    await validateExitExamApproval(request);
    return request;
}

export async function validateExitExamApproval(request) {
    const student = await findAdvisingStudent(request.student);
    const [{ courses }, outcomes] = await Promise.all([
        loadRemainingCourses(student),
        latestOutcomeMap(student._id),
    ]);
    const failedCourseIds = [...outcomes.entries()]
        .filter(([, value]) => value.entry.outcome === "failed")
        .map(([courseId]) => courseId)
        .filter((courseId) => courses.some((course) => idKey(course) === courseId));
    if (failedCourseIds.length !== 1 || failedCourseIds[0] !== idKey(request.course)) {
        throw graduationError(409, "This student no longer has exactly one remaining failed course matching the exit-exam request.");
    }
    return student;
}

async function termAllowances(student, terms) {
    const standard = getAdvisingAllowance(student).standardAllowance;
    const requests = await ExtraHoursRequest.find({
        student: student._id,
        academicTerm: { $in: terms.map((term) => term._id) },
        status: { $in: ACTIVE_EXTRA_HOURS_STATUSES },
    }).select("academicTerm totalExtraHours");
    const extras = new Map();
    for (const request of requests) {
        const key = idKey(request.academicTerm);
        extras.set(key, (extras.get(key) ?? 0) + request.totalExtraHours);
    }
    return new Map(terms.map((term) => [idKey(term), Math.min(34, standard + (extras.get(idKey(term)) ?? 0))]));
}

export async function assessGraduationPlan(plan, student) {
    const [{ courses, completedCodes, currentCodes }, terms, outcomes] = await Promise.all([
        loadRemainingCourses(student),
        getNextPlanningTerms(),
        latestOutcomeMap(student._id),
    ]);
    const issues = [];
    const remainingById = new Map(courses.map((course) => [idKey(course), course]));
    const assignedByCourse = new Map();
    const termsById = new Map(terms.map((term) => [idKey(term), term]));

    if (terms.length < 3) {
        issues.push("An administrator must add the next Winter, Spring and Summer academic terms before this plan can be submitted.");
    }

    for (const entry of plan.entries) {
        const courseId = idKey(entry.course);
        const course = remainingById.get(courseId);
        const term = termsById.get(idKey(entry.academicTerm));
        if (!course) {
            issues.push(`${entry.canonicalCode} is no longer a remaining course for this student.`);
            continue;
        }
        if (!term) {
            issues.push(`${entry.canonicalCode} is not assigned to one of the next available terms.`);
            continue;
        }
        if (course.offeringSeason !== "Any" && course.offeringSeason !== term.season) {
            issues.push(`${course.canonicalCode} is offered in ${course.offeringSeason}, not ${term.season}.`);
            continue;
        }
        if (assignedByCourse.has(courseId)) {
            issues.push(`${course.canonicalCode} is assigned more than once.`);
            continue;
        }
        assignedByCourse.set(courseId, { course, term });
    }

    const unassigned = courses.filter((course) => !assignedByCourse.has(idKey(course)));
    let exitRequest = null;
    if (plan.exitExamRequest) {
        exitRequest = await ExitExamRequest.findOne({
            _id: plan.exitExamRequest,
            student: student._id,
            status: "approved",
        });
        if (!exitRequest) {
            issues.push("The selected exit-exam approval is no longer valid.");
        } else {
            const failedRemainingCourseIds = [...outcomes.entries()]
                .filter(([courseId, value]) => remainingById.has(courseId) && value.entry.outcome === "failed")
                .map(([courseId]) => courseId);
            if (failedRemainingCourseIds.length !== 1 || failedRemainingCourseIds[0] !== idKey(exitRequest.course)) {
                issues.push("The exit-exam approval no longer matches the student's single remaining failed course.");
            }
            if (unassigned.length !== 1 || idKey(unassigned[0]) !== idKey(exitRequest.course)) {
                issues.push("An exit exam may replace only the single unassigned failed course covered by its approval.");
            }
        }
    }
    if (unassigned.length > 0 && (!exitRequest || unassigned.length !== 1 || idKey(unassigned[0]) !== idKey(exitRequest.course))) {
        const codes = unassigned.map((course) => course.canonicalCode).join(", ");
        issues.push(`Assign every remaining course before submission. Still unassigned: ${codes}.`);
    }
    if (unassigned.length === 0 && exitRequest) {
        issues.push("Remove the exit-exam selection because its course is already assigned to a term.");
    }

    const alreadySatisfied = new Set([...completedCodes, ...currentCodes]);
    for (const { course, term } of assignedByCourse.values()) {
        for (const prerequisite of course.prerequisites) {
            if (alreadySatisfied.has(prerequisite)) continue;
            const prerequisiteCourse = courses.find((item) => item.canonicalCode === prerequisite);
            const plannedPrerequisite = prerequisiteCourse
                ? assignedByCourse.get(idKey(prerequisiteCourse))
                : null;
            if (!plannedPrerequisite || plannedPrerequisite.term.termStartDate >= term.termStartDate) {
                issues.push(`${course.canonicalCode} must be scheduled after prerequisite ${prerequisite}.`);
            }
        }
    }

    const allowances = await termAllowances(student, terms);
    const termAssessments = terms.map((term) => {
        const plannedCreditHours = [...assignedByCourse.values()]
            .filter((item) => idKey(item.term) === idKey(term))
            .reduce((sum, item) => sum + item.course.creditHours, 0);
        const allowedCreditHours = allowances.get(idKey(term));
        if (plannedCreditHours > allowedCreditHours) {
            issues.push(`${term.season} ${term.academicYear} has ${plannedCreditHours} credit hours, above the student's ${allowedCreditHours}-hour limit.`);
        }
        return {
            academicTerm: term._id,
            academicYear: term.academicYear,
            season: term.season,
            plannedCreditHours,
            allowedCreditHours,
        };
    });

    return {
        issues: [...new Set(issues)],
        snapshot: {
            remainingCourseCodes: courses.map((course) => course.canonicalCode),
            exitExamCourseCode: exitRequest?.courseCode ?? null,
            termAssessments,
            verifiedAt: new Date(),
        },
    };
}
