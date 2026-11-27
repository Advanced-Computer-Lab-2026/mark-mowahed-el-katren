import mongoose from "mongoose";
import { Student } from "../models/User.js";
import AcademicTerm from "../models/AcademicTerm.js";
import CourseOffering from "../models/CourseOffering.js";
import StudentSchedule from "../models/StudentSchedule.js";
import Transcript from "../models/Transcript.js";
import ExtraHoursRequest, { UNRESOLVED_EXTRA_HOURS_STATUSES } from "../models/ExtraHoursRequest.js";
import { getAdvisingAllowance } from "./advisingAllowance.js";
import { latestOutcomeByCourse } from "./academicOutcomes.js";
import { checkBachelorCourseLimits } from "./bachelorProject.js";
import { getGraduationWindow } from "./graduationEligibility.js";
import { extraHoursCourseIneligibility } from "./extraHoursCourseEligibility.js";
import { draftOfferingIds } from "../utils/schedule.js";

function fail(statusCode, message) {
    throw Object.assign(new Error(message), { statusCode });
}
const ID_LABELS = { studentId: "student", student: "student", academicTermId: "academic term", term: "academic term", requestId: "request", excludeRequestId: "request", financialRecordId: "financial record", offeringId: "course" };
function requireId(value, label) {
    if (!(typeof value === "string" || value instanceof mongoose.Types.ObjectId)
        || !mongoose.isValidObjectId(value)) fail(400, `The selected ${ID_LABELS[label] ?? "record"} is not valid.`);
    return String(value);
}

/**
 * Resolver injection is server configuration for the future graduation service,
 * never an HTTP-body option. Calculations perform reads only; submission and
 * activation must recheck inside their own consistency boundary in later phases.
 */
export function createExtraHoursCalculator({ assessGraduation = getGraduationWindow } = {}) {
    return async function calculateExtraHoursEligibilityAndPricing({
        studentId, academicTermId, requestedItems, excludeRequestId = null, session = null,
    } = {}) {
        requireId(studentId, "studentId");
        requireId(academicTermId, "academicTermId");
        if (excludeRequestId !== null) requireId(excludeRequestId, "excludeRequestId");
        if (!Array.isArray(requestedItems) || !requestedItems.length || requestedItems.length > 34) {
            fail(400, "Select between 1 and 34 extra-hours courses.");
        }
        const seen = new Set();
        const selections = requestedItems.map((item) => {
            const offeringId = requireId(item?.offeringId, "offeringId");
            if (seen.has(offeringId)) fail(400, "A course offering cannot be requested twice.");
            seen.add(offeringId);
            if (!Number.isInteger(item.requestedExtraHours) || item.requestedExtraHours < 1 || item.requestedExtraHours > 34) {
                fail(400, "Each course's extra hours must be a whole number from 1 to 34.");
            }
            return { offeringId, requestedExtraHours: item.requestedExtraHours };
        });

        // Sequential reads also support being called with a transaction session.
        const student = await Student.findById(studentId).session(session);
        if (!student) fail(404, "Student not found.");
        if (!student.isActive || student.studentType !== "advising") fail(400, "An active advising student is required.");
        const allowance = getAdvisingAllowance(student);
        if (allowance.isProbation) fail(400, "Probation students cannot receive extra credit hours.");
        const academicTerm = await AcademicTerm.findById(academicTermId).session(session);
        if (!academicTerm) fail(404, "Academic term not found.");
        const schedule = await StudentSchedule.findOne({ student: studentId, academicTerm: academicTermId })
            .populate({ path: "entries.offering", populate: { path: "course" } }).session(session);
        if (!schedule) fail(404, "Create an advising draft for the selected term before requesting extra hours.");
        if (schedule.scheduleType !== "advising" || schedule.status !== "draft") fail(409, "Extra hours can only be requested for an advising draft.");

        const requestFilter = { student: studentId, academicTerm: academicTermId };
        if (excludeRequestId !== null) requestFilter._id = { $ne: excludeRequestId };
        const existingRequests = await ExtraHoursRequest.find(requestFilter).session(session);
        if (existingRequests.some((request) => UNRESOLVED_EXTRA_HOURS_STATUSES.includes(request.status))) {
            fail(409, "This student already has an unresolved extra-hours request for the selected term.");
        }
        const existingActiveExtraHours = existingRequests
            .filter((request) => request.status === "paid" || request.status === "deferred")
            .reduce((sum, request) => {
                if (!Number.isInteger(request.totalExtraHours) || request.totalExtraHours < 1) {
                    fail(409, "An active extra-hours record has invalid hours; correct it before proceeding.");
                }
                return sum + request.totalExtraHours;
            }, 0);

        // Every course in the draft counts, including those with no sessions assigned yet.
        const draftIds = draftOfferingIds(schedule);
        const draftOfferings = await CourseOffering.find({ _id: { $in: draftIds } }).populate("course").session(session);
        if (draftOfferings.length !== draftIds.length) {
            fail(409, "The draft contains a course that is no longer offered. Save the draft again to remove it.");
        }
        const selectedCourseIds = new Set();
        let currentSelectedHours = 0;
        for (const offering of draftOfferings) {
            const course = offering?.course;
            if (!course || String(offering.academicTerm) !== String(academicTerm._id)
                || !Number.isInteger(course.creditHours) || course.creditHours < 1) {
                fail(409, "The draft contains an invalid course or term reference.");
            }
            if (selectedCourseIds.has(String(course._id))) fail(409, "The draft contains the same course more than once.");
            selectedCourseIds.add(String(course._id));
            currentSelectedHours += course.creditHours;
        }
        const isBachelorProject = Boolean(schedule.bachelorProject);
        const usableStartingAllowance = isBachelorProject
            ? existingActiveExtraHours
            : allowance.standardAllowance + existingActiveExtraHours;
        if (currentSelectedHours > usableStartingAllowance) {
            fail(409, "The existing draft already exceeds its usable allowance. Remove the courses needing approval before requesting them.");
        }

        const transcripts = await Transcript.find({ student: studentId })
            .populate("academicTerm", "academicYear season")
            .populate("entries.course").session(session);
        const outcomes = latestOutcomeByCourse(transcripts, academicTerm);
        const passedCodes = new Set();
        // Only as-of-term outcomes can satisfy prerequisites, never future passes.
        for (const { entry } of outcomes.values()) {
            if (entry.outcome === "passed" && entry.course?.canonicalCode) passedCodes.add(entry.course.canonicalCode);
        }

        const offerings = await CourseOffering.find({ _id: { $in: selections.map((item) => item.offeringId) } })
            .populate("course").session(session);
        const byId = new Map(offerings.map((offering) => [String(offering._id), offering]));
        const courseIds = new Set();
        const requestedCourses = selections.map((selection) => {
            const offering = byId.get(selection.offeringId);
            if (!offering) fail(404, "A requested offering was not found.");
            const course = offering.course;
            const ineligibility = extraHoursCourseIneligibility({ offering, student, academicTerm, selectedCourseIds, outcomes, passedCodes });
            if (ineligibility) fail(400, ineligibility);
            if (courseIds.has(String(course._id))) {
                fail(400, "A requested course must be unique and not already present in the draft.");
            }
            courseIds.add(String(course._id));
            if (selection.requestedExtraHours > course.creditHours) fail(400, "Requested extra hours cannot exceed the course's full hours.");
            const outcome = outcomes.get(String(course._id))?.entry.outcome;
            const isRepeated = outcome === "failed" || outcome === "unattended";
            const ratePerHour = isRepeated ? 1000 : 800;
            return {
                course: course._id,
                offering: offering._id,
                canonicalCode: course.canonicalCode,
                title: course.title,
                courseCreditHours: course.creditHours,
                requestedExtraHours: selection.requestedExtraHours,
                isRepeated,
                ratePerHour,
                costSubtotal: selection.requestedExtraHours * ratePerHour,
            };
        });
        const totalCourseCreditHours = requestedCourses.reduce((sum, item) => sum + item.courseCreditHours, 0);
        const totalExtraHours = requestedCourses.reduce((sum, item) => sum + item.requestedExtraHours, 0);
        const projectedTotalHours = currentSelectedHours + totalCourseCreditHours;

        let maximumExtraHours;
        let graduationSnapshot;
        if (isBachelorProject) {
            const draftCourseDocs = draftOfferings.map((offering) => offering.course);
            const requestedCourseDocs = selections.map((selection) => byId.get(selection.offeringId).course);
            const limits = checkBachelorCourseLimits([...draftCourseDocs, ...requestedCourseDocs]);
            if (!limits.valid) fail(400, limits.errors[0]);
            if (totalExtraHours !== totalCourseCreditHours) {
                fail(400, `All courses taken with the bachelor project count as extra hours (${totalCourseCreditHours} hours required).`);
            }
            if (projectedTotalHours > 34 || existingActiveExtraHours + totalExtraHours > 34) {
                fail(400, "Total usable and scheduled hours cannot exceed 34.");
            }
            maximumExtraHours = 34;
            const graduation = await assessGraduation({ student, academicTerm, session });
            graduationSnapshot = {
                studentId: String(student._id), academicTermId: String(academicTerm._id),
                verified: Boolean(graduation?.verified), withinOneYear: Boolean(graduation?.withinOneYear),
                source: graduation?.source || "bachelor-project-flow", reference: graduation?.reference ?? null,
            };
        } else {
            const neededExtraHours = Math.max(0, projectedTotalHours - allowance.standardAllowance - existingActiveExtraHours);
            if (neededExtraHours === 0) fail(400, "These courses fit the current allowance; an extra-hours request is unnecessary.");
            if (totalExtraHours !== neededExtraHours) fail(400, `Requested extra hours must equal the additional schedule overflow (${neededExtraHours} hours).`);
            if (projectedTotalHours > 34 || allowance.standardAllowance + existingActiveExtraHours + totalExtraHours > 34) {
                fail(400, "Total usable and scheduled hours cannot exceed 34.");
            }

            const graduation = await assessGraduation({ student, academicTerm, session });
            if (!graduation || graduation.studentId !== String(student._id) || graduation.academicTermId !== String(academicTerm._id)
                || typeof graduation.verified !== "boolean" || typeof graduation.withinOneYear !== "boolean"
                || typeof graduation.source !== "string" || !graduation.source.trim()
                || (graduation.verified && (typeof graduation.reference !== "string" || !graduation.reference.trim()))
                || (graduation.withinOneYear && !graduation.verified)) {
                fail(409, "Graduation assessment must contain verified, student- and term-specific evidence.");
            }
            graduationSnapshot = {
                studentId: graduation.studentId, academicTermId: graduation.academicTermId,
                verified: graduation.verified, withinOneYear: graduation.withinOneYear,
                source: graduation.source, reference: graduation.reference ?? null,
            };
            maximumExtraHours = Math.min(34 - allowance.standardAllowance,
                graduation.verified && graduation.withinOneYear ? 34 : 3);
            if (existingActiveExtraHours + totalExtraHours > maximumExtraHours) {
                if (!graduation.verified) fail(409, "Graduation within one year must be verified before granting more than three cumulative extra hours.");
                fail(400, "A student not graduating within one year may receive at most three cumulative extra hours above the standard allowance.");
            }
        }

        return {
            requestedCourses,
            totalCourseCreditHours,
            totalExtraHours,
            totalCost: requestedCourses.reduce((sum, item) => sum + item.costSubtotal, 0),
            currency: "EGP",
            eligibility: {
                schedule: schedule._id, scheduleVersion: schedule.__v ?? 0,
                gpa: student.gpa, currentSemester: student.currentSemester,
                baseAllowance: allowance.baseAllowance, standardAllowance: allowance.standardAllowance,
                currentSelectedHours, existingActiveExtraHours, projectedTotalHours, maximumExtraHours,
                isBachelorProject,
                graduation: graduationSnapshot, checkedAt: new Date(), rulesVersion: allowance.rulesVersion,
            },
        };
    };
}

export const calculateExtraHoursEligibilityAndPricing = createExtraHoursCalculator();
