import CourseOffering from "../models/CourseOffering.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import { getAdvisingAllowance } from "./advisingAllowance.js";
import { draftOfferingIds } from "../utils/schedule.js";

export const ACTIVE_EXTRA_HOURS_STATUSES = ["paid", "deferred"];

function idKey(id) {
    return (id?._id ?? id)?.toString?.() ?? "";
}

/**
 * Credit-hour totals for an advising schedule. Hours come from the course model's
 * derived creditHours value; only settled extra hours are usable in a schedule.
 */
export async function getAdvisingCreditHours(schedule, { offerings, activeRequests } = {}) {
    const offeringIds = draftOfferingIds(schedule);
    const [selectedOfferings, settledRequests] = await Promise.all([
        offerings ?? CourseOffering.find({ _id: { $in: offeringIds } }).populate("course"),
        activeRequests ?? ExtraHoursRequest.find({
            student: schedule.student._id,
            academicTerm: schedule.academicTerm._id,
            status: { $in: ACTIVE_EXTRA_HOURS_STATUSES },
        }).select("totalExtraHours"),
    ]);

    const byId = new Map(selectedOfferings.map((offering) => [idKey(offering._id), offering]));
    const selected = offeringIds.reduce((sum, id) => {
        const course = byId.get(id)?.course;
        return sum + (Number.isInteger(course?.creditHours) ? course.creditHours : 0);
    }, 0);
    const extra = settledRequests.reduce((sum, request) => sum + request.totalExtraHours, 0);

    let standardAllowance = null;
    try {
        standardAllowance = getAdvisingAllowance(schedule.student).standardAllowance;
    } catch {
        // Keep the draft readable; validation reports why the allowance is unavailable.
    }

    const isBachelorProject = Boolean(schedule.bachelorProject);
    const allowed = isBachelorProject ? 0 : standardAllowance;

    return {
        selected,
        allowed,
        extra,
        remaining: allowed === null ? null : allowed + extra - selected,
        isBachelorProject,
        standardAllowance,
    };
}
