import { courseIneligibilityReason } from "./courseEligibility.js";

/**
 * Shared by the form's course choices and the authoritative calculator (Req 83).
 * A requested course follows the same rule as the draft's other courses (Req 70), or
 * is a repeated course: its latest attempt was failed or unattended, priced at the
 * repeated-course rate. `outcomes` and `passedCodes` are as of the request's term.
 */
export function extraHoursCourseIneligibility({ offering, student, academicTerm, selectedCourseIds, outcomes, passedCodes }) {
    const course = offering.course;
    if (String(offering.academicTerm) !== String(academicTerm._id) || !offering.isPublished) return "Requested courses must be published in the selected academic term.";
    if (!course?.isActive || !Number.isInteger(course.creditHours) || course.creditHours < 1) return "A requested course is inactive or has invalid credit hours.";
    if (selectedCourseIds.has(String(course._id))) return `${course.canonicalCode} is already in the draft, so it can't be requested as extra hours.`;

    const outcome = outcomes.get(String(course._id))?.entry.outcome;
    if (outcome === "failed" || outcome === "unattended") return null;

    const passedCourseIds = new Set([...outcomes]
        .filter(([, { entry }]) => entry.outcome === "passed")
        .map(([courseId]) => courseId));
    return courseIneligibilityReason(course, {
        major: student.major ?? null,
        currentSemester: student.currentSemester,
        season: academicTerm.season,
        passedCodes,
        passedCourseIds,
        mandatoryCourseIds: new Set(),
    });
}
