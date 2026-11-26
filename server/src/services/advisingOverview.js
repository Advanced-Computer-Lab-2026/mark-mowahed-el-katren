import { PROBATION_GPA_THRESHOLD } from "../models/User.js";
import { transcriptFlagsForStudents } from "./academicHistory.js";
import { getAdvisingAllowance } from "./advisingAllowance.js";
import { evaluateBachelorProjectEligibility } from "./bachelorProject.js";

export const ADVISING_REASON_LABELS = {
    probation: "Probation",
    transfer: "Transfer",
    undeclared_major: "Undeclared major",
    unattended: "Unattended courses",
    failed_season: "More than two failed courses in a season",
};

export function deriveAdvisingReasons(student, flags) {
    const reasons = [];
    if (student.academicStanding === "Probation") {
        reasons.push(ADVISING_REASON_LABELS.probation);
    }
    if (student.isTransfer) {
        reasons.push(ADVISING_REASON_LABELS.transfer);
    }
    if (!student.major) {
        reasons.push(ADVISING_REASON_LABELS.undeclared_major);
    }
    if (flags?.unattended) {
        reasons.push(ADVISING_REASON_LABELS.unattended);
    }
    if (flags?.failedSeason) {
        reasons.push(ADVISING_REASON_LABELS.failed_season);
    }
    return reasons;
}

export function buildCreditHourAllowanceSummary(student) {
    try {
        const allowance = getAdvisingAllowance(student);
        return {
            available: true,
            ...allowance,
            canReceiveIncrease: !allowance.isProbation,
            reason: allowance.isProbation
                ? "On probation (GPA 3.70 or above): 25% reduction rounded up; extra hours cannot be requested."
                : "Standard credit-hour allowance for the student's current semester.",
        };
    } catch (error) {
        return {
            available: false,
            baseAllowance: null,
            standardAllowance: null,
            isProbation: Number.isFinite(student.gpa) && student.gpa >= PROBATION_GPA_THRESHOLD,
            academicStanding: student.academicStanding,
            canReceiveIncrease: false,
            reason: error.message,
        };
    }
}

export async function getAdvisingOverviewExtras(student, academicTerm = null) {
    const [flagsMap, bachelorProjectEligibility] = await Promise.all([
        transcriptFlagsForStudents([student._id]),
        evaluateBachelorProjectEligibility(student, academicTerm),
    ]);

    return {
        advisingReasons: deriveAdvisingReasons(student, flagsMap.get(String(student._id))),
        creditHourAllowance: buildCreditHourAllowanceSummary(student),
        bachelorProjectEligibility,
    };
}
