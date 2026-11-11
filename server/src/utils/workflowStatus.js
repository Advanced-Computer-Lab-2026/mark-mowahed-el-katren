/**
 * Derives a student's workflow status and blocking step.
 * The status is calculated from stored schedule/request data and is never set
 * manually by an advisor (req 6, 50).
 *
 * Current data supports normal-student states Not Started and Schedule Assigned,
 * plus advising-student states Not Started, Draft, Ready for Student Review,
 * Change Request Pending and Processed.
 * Extra-hours states use only the displayed schedule's term. Processed schedules
 * never regress because a historical financial record remains deferred.
 *
 * @param {object} input
 * @param {{ status: string, scheduleType?: string, updatedAt: Date } | null} input.schedule  the student's latest StudentSchedule
 * @param {Array<{ updatedAt: Date }>} input.pendingOverrides          the student's pending OverrideRequests
 * @param {string} [input.studentType="advising"]                      normal or advising
 * @returns {{ workflowStatus: string, blockingStep: string }}
 */
export function extraHoursForSchedule(schedule, requests = []) {
    const termId = schedule?.academicTerm?._id ?? schedule?.academicTerm;
    if (!termId) return [];
    return requests.filter((request) => String(request.academicTerm?._id ?? request.academicTerm) === String(termId));
}

export function deriveWorkflowStatus({ schedule, pendingOverrides = [], studentType = "advising", extraHoursRequests = [] }) {
    if (studentType === "normal") {
        if (!schedule) {
            return {
                workflowStatus: "Not Started",
                blockingStep: "Coordinator has not assigned a schedule group",
            };
        }

        // Whole-schedule swap requests are a later sprint feature and have no
        // persisted model yet. A standard schedule therefore currently means
        // the normal student has an assigned schedule.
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
