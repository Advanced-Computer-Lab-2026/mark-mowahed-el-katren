/** Shared by the form's course choices and the authoritative calculator. */
export function extraHoursCourseIneligibility({ offering, student, academicTerm, selectedCourseIds, outcomes, passedCodes }) {
    const course = offering.course;
    if (String(offering.academicTerm) !== String(academicTerm._id) || !offering.isPublished) return "Requested offerings must be published in the selected academic term.";
    if (!course?.isActive || !Number.isInteger(course.creditHours) || course.creditHours < 1) return "A requested course is inactive or has invalid credit hours.";
    if (selectedCourseIds.has(String(course._id))) return "A requested course must be unique and not already present in the draft.";
    if (outcomes.get(String(course._id))?.entry.outcome === "passed") return "Completed courses cannot be requested again.";
    if (course.majorScope !== "BOTH" && course.majorScope !== student.major) return "A requested course is outside the student's major.";
    const recommendedSemester = course.recommendedSemesterFor(student.major);
    if (recommendedSemester === null || recommendedSemester > student.currentSemester
        || !offering.eligibleGroups.some((group) => group.semester === student.currentSemester && (group.major ?? null) === (student.major ?? null))) {
        return "A requested offering is not eligible for the student's semester and major.";
    }
    if (course.offeringSeason !== "Any" && course.offeringSeason !== academicTerm.season) return "A requested course is not offered in the selected season.";
    if (course.prerequisites.some((code) => !passedCodes.has(code))) return "A requested course has unmet prerequisites.";
    return null;
}
