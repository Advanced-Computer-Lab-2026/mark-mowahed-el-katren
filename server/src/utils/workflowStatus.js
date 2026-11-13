import { effectiveSwapStatus, swapStatusLabel } from "./swapRequests.js";

/**
 * Derives a student's workflow status and blocking step.
 * The status is calculated from stored schedule/request data and is never set
 * manually by an advisor (req 6, 50).
 *
 * Current data supports normal-student states Not Started, Schedule Assigned and the four
 * swap states, plus advising-student states Not Started, Draft, Ready for Student Review,
 * Change Request Pending, Reopened and Processed.
 * Extra-hours and swap states use only the displayed schedule's term. Processed schedules
 * never regress because a historical financial record remains deferred.
 *
 * @param {object} input
 * @param {{ status: string, scheduleType?: string, updatedAt: Date } | null} input.schedule  the student's latest StudentSchedule
 * @param {Array<{ updatedAt: Date }>} input.pendingOverrides          the student's pending OverrideRequests
 * @param {string} [input.studentType="advising"]                      normal or advising
 * @param {Array} [input.extraHoursRequests=[]]                        the student's extra-hours requests
 * @param {Array} [input.swapRequests=[]]                              the student's SwapRequests, academicTerm populated
 * @returns {{ workflowStatus: string, blockingStep: string }}
 */
export function extraHoursForSchedule(schedule, requests = []) {
    const termId = schedule?.academicTerm?._id ?? schedule?.academicTerm;
    if (!termId) return [];
    return requests.filter((request) => String(request.academicTerm?._id ?? request.academicTerm) === String(termId));
}

/**
 * The swap requests belonging to the displayed schedule's term, newest first, so a request
 * left over from an earlier term cannot describe the schedule on screen. Mirrors
 * extraHoursForSchedule.
 */
export function swapsForSchedule(schedule, requests = []) {
    const termId = schedule?.academicTerm?._id ?? schedule?.academicTerm;
    if (!termId) return [];
    return requests.filter((request) => String(request.academicTerm?._id ?? request.academicTerm) === String(termId));
}

export function deriveWorkflowStatus({ schedule, pendingOverrides = [], studentType = "advising", extraHoursRequests = [], swapRequests = [] }) {
    if (studentType === "normal") {
        if (!schedule) {
            return {
                workflowStatus: "Not Started",
                blockingStep: "Coordinator has not assigned a schedule group",
            };
        }

        // Whole-schedule swaps (Reqs 35-39). "Expired" is derived from the term's
        // swapDeadline by effectiveSwapStatus, never stored, so there is one definition of
        // it here and in the swap routes. An open request outranks history; otherwise the
        // most recent final request describes what last happened to this schedule.
        const swaps = swapsForSchedule(schedule, swapRequests);
        const statuses = swaps.map((request) => effectiveSwapStatus(request, request.academicTerm));

        if (statuses.includes("open")) {
            return {
                workflowStatus: swapStatusLabel("open"),
                // Nobody on staff is blocked: a swap waits for another student to complete it.
                blockingStep: "Waiting for another student to complete the swap",
            };
        }
        if (statuses.length > 0) {
            return {
                workflowStatus: swapStatusLabel(statuses[0]),
                blockingStep: "None",
            };
        }

        return {
            workflowStatus: "Schedule Assigned",
            blockingStep: "None",
        };
    }

    if (pendingOverrides.length > 0) {
        return {
            workflowStatus: "Change Request Pending",
            blockingStep: "Advisor decision on the student's override request",
        };
    }

    if (!schedule) {
        return {
            workflowStatus: "Not Started",
            blockingStep: "Advisor has not created a draft schedule",
        };
    }

    if (schedule.status !== "processed") {
        const requests = extraHoursForSchedule(schedule, extraHoursRequests);
        const states = [
            ["pending", "Pending Approval", "Coordinator decision on extra credit hours request"],
            ["awaiting_payment_choice", "Awaiting Payment Choice", "Student must choose Pay Now or Next Installment settlement"],
            ["awaiting_payment", "Awaiting Payment", "Successful payment is required before extra hours can be activated"],
            ["awaiting_deferred_confirmation", "Awaiting Installment Confirmation", "Confirmation of the next-installment charge is required"],
            ["deferred", "Deferred to Next Installment", "None"],
        ];
        for (const [status, workflowStatus, blockingStep] of states) {
            if (requests.some((request) => request.status === status)) return { workflowStatus, blockingStep };
        }
    }

    switch (schedule.status) {
        case "draft":
            // Req 82: a processed schedule reopened for changes, until it is marked ready again.
            if (schedule.reopenedAt) {
                return {
                    workflowStatus: "Reopened",
                    blockingStep: "Advisor must finish the reopened schedule and mark it ready for student review again",
                };
            }
            return {
                workflowStatus: "Draft",
                blockingStep: "Advisor must finish the draft and mark it ready for student review",
            };
        case "ready_for_student_review":
            return {
                workflowStatus: "Ready for Student Review",
                blockingStep: "Waiting for the student to review the schedule",
            };
        case "processed":
            return {
                workflowStatus: "Processed",
                blockingStep: "None",
            };
        default:
            return {
                workflowStatus: "Not Started",
                blockingStep: "Advisor has not created a draft schedule",
            };
    }
}

/**
 * Schedule status shown to advisors (req 52 "schedule status" filter).
 * "not_started" when the student has no schedule yet.
 */
export function deriveScheduleStatus(schedule) {
    return schedule ? schedule.status : "not_started";
}
