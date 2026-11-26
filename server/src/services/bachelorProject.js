import Course from "../models/Course.js";
import Transcript from "../models/Transcript.js";
import { latestOutcomeByCourse } from "./academicOutcomes.js";

export const BACHELOR_PROJECT_SEASONS = ["Winter", "Spring"];

export const ENGLISH_COURSE_CODES = new Set(["AS 102", "SM 101", "CPS 402", "RPW 401"]);

function idKey(id) {
    return id?.toString?.() ?? "";
}

export function isEnglishCourse(course) {
    if (!course) return false;
    return ENGLISH_COURSE_CODES.has(course.canonicalCode)
        || ["AS", "SM", "CPS", "RPW", "ENGL"].includes(course.codePrefix)
        || /\b(english|rpw|research paper writing)\b/i.test(course.title ?? "");
}

export function isGermanCourse(course) {
    if (!course) return false;
    return course.codePrefix === "DE" || /\bgerman\b/i.test(course.title ?? "");
}

export function isBachelorHumanityCourse(course) {
    if (!course) return false;
    return isGermanCourse(course)
        || course.canonicalCode === "MNGT 601"
        || /introduction to management/i.test(course.title ?? "")
        || course.canonicalCode === "HUMA 1001"
        || /project management/i.test(course.title ?? "")
        || course.codePrefix === "SEM"
        || /\bseminar\b/i.test(course.title ?? "");
}

export function classifyBachelorAccompanyingCourse(course) {
    if (isBachelorHumanityCourse(course)) return "humanity";
    if (course?.courseType === "core") return "core";
    return "other";
}

function appliesToMajorScope(course, major) {
    if (!major) return course.majorScope === "BOTH";
    return course.majorScope === "BOTH" || course.majorScope === major;
}

/**
 * Req 59 bachelor-project eligibility:
 * - Requires a declared CS or DMET major.
 * - Requires all active English courses (including RPW) to be passed.
 * - Requires all active semester 1-6 core courses for the major plus Introduction to
 *   Management (MNGT 601), excluding German (DE 101-404) and electives, to have zero
 *   unattended/unattempted courses and at most 2 failed courses.
 */
export async function evaluateBachelorProjectEligibility(student, academicTerm = null, { session } = {}) {
    let coursesQuery = Course.find({ isActive: true, courseType: { $ne: "elective" } })
        .select("codePrefix canonicalCode title courseType majorScope recommendedSemester majorSemesterOverrides");
    let transcriptsQuery = Transcript.find({ student: student._id })
            .select("entries academicTerm")
            .populate("academicTerm", "academicYear season");
    if (session) {
        coursesQuery = coursesQuery.session(session);
        transcriptsQuery = transcriptsQuery.session(session);
    }
    let courses;
    let transcripts;
    if (session) {
        courses = await coursesQuery;
        transcripts = await transcriptsQuery;
    } else {
        [courses, transcripts] = await Promise.all([coursesQuery, transcriptsQuery]);
    }

    const latest = latestOutcomeByCourse(transcripts, academicTerm);
    const majorDeclared = student.major === "CS" || student.major === "DMET";

    const englishCourses = courses
        .filter((course) => isEnglishCourse(course) && appliesToMajorScope(course, student.major ?? null))
        .sort((left, right) => left.canonicalCode.localeCompare(right.canonicalCode));

    const incompleteEnglishCourses = [];
    for (const course of englishCourses) {
        const outcome = latest.get(idKey(course._id))?.entry.outcome ?? null;
        if (outcome !== "passed") {
            incompleteEnglishCourses.push({
                courseId: course._id,
                canonicalCode: course.canonicalCode,
                title: course.title,
                outcome: outcome ?? "not_taken",
            });
        }
    }
    const englishComplete = incompleteEnglishCourses.length === 0;

    const failedSem1To6Courses = [];
    const uncompletedSem1To6Courses = [];

    if (majorDeclared) {
        const sem1To6Courses = courses
            .filter((course) => appliesToMajorScope(course, student.major))
            .filter((course) => {
                const sem = course.recommendedSemesterFor(student.major);
                return Number.isInteger(sem) && sem >= 1 && sem <= 6;
            })
            .filter((course) => !isEnglishCourse(course) && !isGermanCourse(course))
            .filter((course) => (
                course.courseType === "core"
                || course.canonicalCode === "MNGT 601"
                || /introduction to management/i.test(course.title ?? "")
            ))
            .sort((left, right) =>
                (left.recommendedSemesterFor(student.major) ?? 0) - (right.recommendedSemesterFor(student.major) ?? 0)
                || left.canonicalCode.localeCompare(right.canonicalCode)
            );

        for (const course of sem1To6Courses) {
            const sem = course.recommendedSemesterFor(student.major);
            const outcome = latest.get(idKey(course._id))?.entry.outcome ?? null;
            if (outcome === "passed") continue;
            const item = {
                courseId: course._id,
                canonicalCode: course.canonicalCode,
                title: course.title,
                recommendedSemester: sem,
                outcome: outcome ?? "not_taken",
            };
            if (outcome === "failed") {
                failedSem1To6Courses.push(item);
            } else {
                uncompletedSem1To6Courses.push(item);
            }
        }
    }

    const reasons = [];
    if (!majorDeclared) {
        reasons.push("A declared CS or DMET major is required before starting the bachelor project.");
    }
    if (!englishComplete) {
        const codes = incompleteEnglishCourses.map((course) => course.canonicalCode).join(", ");
        reasons.push(`All English courses including RPW must be passed (${codes} remaining).`);
    }
    if (majorDeclared && uncompletedSem1To6Courses.length > 0) {
        const preview = uncompletedSem1To6Courses.slice(0, 5).map((course) => course.canonicalCode).join(", ");
        const extra = uncompletedSem1To6Courses.length > 5
            ? `, and ${uncompletedSem1To6Courses.length - 5} more`
            : "";
        reasons.push(
            `All semester 1–6 courses (excluding German) must be attempted without unattended or missing courses (${preview}${extra}).`
        );
    }
    if (majorDeclared && failedSem1To6Courses.length > 2) {
        const codes = failedSem1To6Courses.map((course) => course.canonicalCode).join(", ");
        reasons.push(`At most 2 failed courses from semesters 1–6 are allowed (${failedSem1To6Courses.length} failed: ${codes}).`);
    }

    const eligible = majorDeclared
        && englishComplete
        && uncompletedSem1To6Courses.length === 0
        && failedSem1To6Courses.length <= 2;

    let summary;
    if (eligible) {
        summary = failedSem1To6Courses.length === 0
            ? "Eligible for the bachelor project (all semester 1–6 courses and English/RPW passed)."
            : `Eligible for the bachelor project (${failedSem1To6Courses.length} failed semester 1–6 ${
                failedSem1To6Courses.length === 1 ? "course" : "courses"
            } allowed; all English/RPW passed).`;
    } else {
        summary = reasons[0] ?? "Not eligible for the bachelor project.";
    }

    return {
        eligible,
        summary,
        reasons,
        majorDeclared,
        englishComplete,
        incompleteEnglishCourses,
        failedSem1To6Count: failedSem1To6Courses.length,
        failedSem1To6Courses,
        uncompletedSem1To6Count: uncompletedSem1To6Courses.length,
        uncompletedSem1To6Courses,
    };
}

/**
 * Req 60: a bachelor-project student may take up to 4 courses with the project:
 * at most 2 core courses and at most 2 humanities (German, Seminar, Introduction to
 * Management, Project Management).
 */
export function checkBachelorCourseLimits(courses) {
    let coreCount = 0;
    let humanityCount = 0;
    const otherCourses = [];

    for (const course of courses) {
        const category = classifyBachelorAccompanyingCourse(course);
        if (category === "core") {
            coreCount += 1;
        } else if (category === "humanity") {
            humanityCount += 1;
        } else if (course?.canonicalCode) {
            otherCourses.push(course.canonicalCode);
        }
    }

    const totalCount = courses.length;
    const errors = [];
    if (otherCourses.length > 0) {
        errors.push(
            `${otherCourses.join(", ")} cannot be taken with the bachelor project. Only up to 2 core courses and 2 humanities (German, Seminar, Introduction to Management, or Project Management) are allowed.`
        );
    }
    if (totalCount > 4) {
        errors.push(`A bachelor-project student may take at most 4 courses with the project (currently ${totalCount}).`);
    }
    if (coreCount > 2) {
        errors.push(`At most 2 core courses may be taken with the bachelor project (currently ${coreCount}).`);
    }
    if (humanityCount > 2) {
        errors.push(`At most 2 humanities courses may be taken with the bachelor project (currently ${humanityCount}).`);
    }

    return {
        valid: errors.length === 0,
        totalCount,
        maxTotal: 4,
        coreCount,
        maxCore: 2,
        humanityCount,
        maxHumanities: 2,
        otherCourses,
        errors,
    };
}
