import { getMandatoryCourseDecisions } from "./mandatoryCourses.js";

/**
 * Req 70: which courses an advising student may take in a term, besides their
 * mandatory courses. The agreed rule is recorded in docs/architecture.md under
 * "Advising draft schedules". Req 79 validation reuses it.
 */

function idKey(id) {
    return id?.toString?.() ?? "";
}

function semesterFor(course, major) {
    return major ? course.recommendedSemesterFor(major) : course.recommendedSemester;
}

/**
 * Everything about the student the rule needs, loaded once per request. Outcomes are
 * as of the draft's term and come from the mandatory-course authority.
 */
export async function loadEligibilityContext(student, academicTerm) {
    const decisions = await getMandatoryCourseDecisions(student._id, academicTerm);
    const passedCodes = new Set();
    const passedCourseIds = new Set();
    const mandatoryCourseIds = new Set();
    for (const [courseId, decision] of decisions) {
        if (decision.isMandatory) {
            mandatoryCourseIds.add(courseId);
        } else if (decision.basis === "passed") {
            passedCourseIds.add(courseId);
            if (decision.canonicalCode) {
                passedCodes.add(decision.canonicalCode);
            }
        }
    }
    return {
        major: student.major ?? null,
        currentSemester: student.currentSemester,
        season: academicTerm.season,
        passedCodes,
        passedCourseIds,
        mandatoryCourseIds,
    };
}

export function isMandatoryCandidate(course, context) {
    return context.mandatoryCourseIds.has(idKey(course._id));
}

/**
 * Returns null when the course is eligible, or a sentence explaining why not.
 * The offering's term and publication are checked by the caller.
 */
export function courseIneligibilityReason(course, context) {
    const code = course.canonicalCode;

    if (!course.isActive) {
        return `${code} is no longer an active course.`;
    }
    if (course.courseType === "elective") {
        return `${code} is an elective, and electives aren't chosen here.`;
    }

    const openToMajor = context.major
        ? course.majorScope === "BOTH" || course.majorScope === context.major
        : course.majorScope === "BOTH";
    if (!openToMajor) {
        return context.major
            ? `${code} isn't open to ${context.major} students.`
            : `${code} is only open to students with a declared major.`;
    }

    if (course.offeringSeason !== "Any" && course.offeringSeason !== context.season) {
        return `${code} is only offered in ${course.offeringSeason}.`;
    }
    if (context.passedCourseIds.has(idKey(course._id))) {
        return `${code} has already been passed.`;
    }

    const missing = course.prerequisites.filter((prerequisite) => !context.passedCodes.has(prerequisite));
    if (missing.length > 0) {
        const list = missing.join(", ");
        return `${code} can't be added: ${missing.length === 1 ? "prerequisite" : "prerequisites"} ${list} ${
            missing.length === 1 ? "hasn't" : "haven't"
        } been passed.`;
    }

    const semester = semesterFor(course, context.major);
    if (semester > context.currentSemester) {
        return `${code} is a semester ${semester} course, and the student is in semester ${context.currentSemester}.`;
    }

    return null;
}

/**
 * Published offerings (with `course` populated) the student may add as other courses:
 * eligible, not mandatory candidates and not already chosen.
 */
export function eligibleOtherOfferings(offerings, context, excludedOfferingIds = new Set()) {
    return offerings
        .filter((offering) => offering.course && !excludedOfferingIds.has(idKey(offering._id)))
        .filter((offering) => !isMandatoryCandidate(offering.course, context))
        .filter((offering) => courseIneligibilityReason(offering.course, context) === null)
        .sort((left, right) =>
            semesterFor(left.course, context.major) - semesterFor(right.course, context.major)
            || left.course.canonicalCode.localeCompare(right.course.canonicalCode)
        );
}
