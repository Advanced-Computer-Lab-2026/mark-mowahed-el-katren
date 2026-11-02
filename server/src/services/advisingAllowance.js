import { deriveAcademicStanding, PROBATION_GPA_THRESHOLD } from "../models/User.js";

export const EXTRA_HOURS_RULES_VERSION = "extra-hours-v1";

function invalid(message) {
    return Object.assign(new Error(message), { statusCode: 400 });
}

/** Shared Req 59 calculation; never accept an allowance supplied by the client. */
export function getAdvisingAllowance(student) {
    const semester = student.currentSemester;
    if (!Number.isInteger(semester) || semester < 3 || semester > 10) {
        throw invalid("Credit-hour allowances are defined only for semesters 3 through 10.");
    }
    if (!Number.isFinite(student.gpa) || student.gpa < 0.7 || student.gpa > 5) {
        throw invalid("A valid student GPA is required to calculate the allowance.");
    }
    const baseAllowance = semester <= 4 ? 34 : semester <= 6 ? 30 : semester === 7 ? 28 : 24;
    const isProbation = student.gpa >= PROBATION_GPA_THRESHOLD;
    return {
        baseAllowance,
        standardAllowance: isProbation ? Math.ceil(baseAllowance * 0.75) : baseAllowance,
        isProbation,
        academicStanding: deriveAcademicStanding(student.gpa),
        rulesVersion: EXTRA_HOURS_RULES_VERSION,
    };
}
