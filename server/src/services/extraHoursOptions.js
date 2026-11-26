import { Student } from "../models/User.js";
import StudentSchedule from "../models/StudentSchedule.js";
import CourseOffering from "../models/CourseOffering.js";
import Transcript from "../models/Transcript.js";
import ExtraHoursRequest, { UNRESOLVED_EXTRA_HOURS_STATUSES } from "../models/ExtraHoursRequest.js";
import { getAdvisingAllowance } from "./advisingAllowance.js";
import { latestOutcomeByCourse } from "./academicOutcomes.js";
import { checkBachelorCourseLimits, classifyBachelorAccompanyingCourse } from "./bachelorProject.js";
import { extraHoursCourseIneligibility } from "./extraHoursCourseEligibility.js";
import { extraHoursError, requireExtraHoursStudent, requireExtraHoursId } from "./extraHoursWorkflow.js";
import { draftOfferingIds } from "../utils/schedule.js";

export async function getExtraHoursOptions(viewer, query) {
    const students = await Student.find({ advisor: viewer._id, studentType: "advising", isActive: true })
        .select("fullName studentId currentSemester gpa").sort({ studentId: 1, _id: 1 });
    const result = { students: students.map((student) => ({ id: student._id, fullName: student.fullName,
        studentId: student.studentId, currentSemester: student.currentSemester, gpa: student.gpa })),
        terms: [], selectedTerm: null, offerings: [], allowance: null, currentSelectedHours: 0,
        existingActiveExtraHours: 0, unresolvedRequestId: null, bachelorProject: null, canRequest: false, blockingReason: "Select a student and academic term." };
    if (query.studentId === undefined || query.studentId === "") return result;
    const student = await requireExtraHoursStudent(viewer, query.studentId);
    if (query.academicTermId !== undefined && query.academicTermId !== "") requireExtraHoursId(query.academicTermId, "academicTermId");
    const schedules = await StudentSchedule.find({ student: student._id, scheduleType: "advising" })
        .sort({ updatedAt: -1, _id: -1 }).populate("academicTerm", "academicYear season");
    result.terms = schedules.filter((schedule) => schedule.academicTerm).map((schedule) => ({
        id: schedule.academicTerm._id, academicYear: schedule.academicTerm.academicYear,
        season: schedule.academicTerm.season, status: schedule.status,
    }));
    const schedule = query.academicTermId
        ? schedules.find((item) => String(item.academicTerm?._id) === query.academicTermId) : schedules[0];
    if (!schedule?.academicTerm) {
        if (query.academicTermId) throw extraHoursError(404, "No advising schedule exists in the selected term.");
        return { ...result, blockingReason: "Create an advising draft before requesting extra hours." };
    }
    result.selectedTerm = { id: schedule.academicTerm._id, academicYear: schedule.academicTerm.academicYear, season: schedule.academicTerm.season };
    try {
        result.allowance = getAdvisingAllowance(student);
    } catch (error) {
        return { ...result, blockingReason: error.message };
    }
    if (result.allowance.isProbation) return { ...result, blockingReason: "Probation students cannot receive extra credit hours." };
    if (schedule.status !== "draft") return { ...result, blockingReason: "Extra hours can only be requested for an advising draft." };
    // Every course in the draft counts, including those with no sessions assigned yet.
    const draftIds = draftOfferingIds(schedule);
    const draftOfferings = await CourseOffering.find({ _id: { $in: draftIds } }).populate("course");
    if (draftOfferings.length !== draftIds.length) {
        return { ...result, blockingReason: "The draft contains a course that is no longer offered. Save the draft again to remove it." };
    }
    const selectedCourseIds = new Set();
    for (const offering of draftOfferings) {
        const course = offering.course;
        if (!course || selectedCourseIds.has(String(course._id)) || String(offering.academicTerm) !== String(schedule.academicTerm._id)) {
            return { ...result, blockingReason: "The draft contains an invalid or duplicated course. Correct the draft first." };
        }
        selectedCourseIds.add(String(course._id));
        result.currentSelectedHours += course.creditHours;
    }
    const requests = await ExtraHoursRequest.find({ student: student._id, academicTerm: schedule.academicTerm._id });
    result.existingActiveExtraHours = requests.filter((request) => ["paid", "deferred"].includes(request.status))
        .reduce((sum, request) => sum + request.totalExtraHours, 0);
    const unresolved = requests.find((request) => UNRESOLVED_EXTRA_HOURS_STATUSES.includes(request.status));
    if (unresolved) return { ...result, unresolvedRequestId: unresolved._id, blockingReason: "This student already has an unresolved request for this term." };
    const isBachelorProject = Boolean(schedule.bachelorProject);
    const draftLimits = isBachelorProject
        ? checkBachelorCourseLimits(draftOfferings.map((offering) => offering.course))
        : null;
    if (isBachelorProject) {
        result.bachelorProject = {
            season: schedule.bachelorProject.season,
            totalUsed: draftLimits.totalCount,
            maxTotal: 4,
            coreUsed: draftLimits.coreCount,
            maxCore: 2,
            humanitiesUsed: draftLimits.humanityCount,
            maxHumanities: 2,
        };
    }
    const usableAllowance = isBachelorProject
        ? result.existingActiveExtraHours
        : result.allowance.standardAllowance + result.existingActiveExtraHours;
    if (result.currentSelectedHours > usableAllowance) return { ...result, blockingReason: "Remove the courses needing approval from the over-limit draft before requesting them." };
    if (isBachelorProject && draftLimits.totalCount >= 4) return { ...result, blockingReason: "This bachelor-project draft already has the maximum of 4 accompanying courses." };
    if (usableAllowance >= 34) return { ...result, blockingReason: "The current allowance already reaches the 34-hour maximum." };
    const transcripts = await Transcript.find({ student: student._id }).populate("academicTerm", "academicYear season").populate("entries.course");
    const outcomes = latestOutcomeByCourse(transcripts, schedule.academicTerm);
    const passedCodes = new Set([...outcomes.values()].filter(({ entry }) => entry.outcome === "passed").map(({ entry }) => entry.course?.canonicalCode));
    const offerings = await CourseOffering.find({ academicTerm: schedule.academicTerm._id, isPublished: true }).populate("course");
    result.offerings = offerings.filter((offering) => !extraHoursCourseIneligibility({
        offering, student, academicTerm: schedule.academicTerm, selectedCourseIds, outcomes, passedCodes,
    })).filter((offering) => {
        if (!isBachelorProject) return true;
        const category = classifyBachelorAccompanyingCourse(offering.course);
        if (category === "core") return draftLimits.coreCount < 2;
        if (category === "humanity") return draftLimits.humanityCount < 2;
        return false;
    }).map((offering) => {
        const course = offering.course;
        const outcome = outcomes.get(String(course._id))?.entry.outcome;
        const isRepeated = ["failed", "unattended"].includes(outcome);
        return { offeringId: offering._id, courseCode: course.canonicalCode, courseName: course.title,
            courseCreditHours: course.creditHours, isRepeated, ratePerHour: isRepeated ? 1000 : 800,
            ...(isBachelorProject && { bachelorCategory: classifyBachelorAccompanyingCourse(course) }) };
    }).sort((left, right) => left.courseCode.localeCompare(right.courseCode));
    result.canRequest = result.offerings.length > 0;
    result.blockingReason = result.canRequest ? null : "No eligible published courses are available outside this draft.";
    return result;
}
