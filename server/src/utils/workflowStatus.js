/**
 * Derives an advising student's workflow status and blocking step.
 * The status is calculated from stored schedule/request data and is never set
 * manually by an advisor (req 6, 50).
 *
 * Only the states that can be derived from data that exists today are produced:
 * Not Started, Draft, Ready for Student Review, Change Request Pending, Processed.
 * Pending Approval, Awaiting Payment Choice, Deferred to Next Installment,
 * Ready to Process and Reopened need Sprint 2 data; extend this function when
 * those models exist.
 *
 * @param {object} input
 * @param {{ status: string, updatedAt: Date } | null} input.schedule  the student's latest StudentSchedule
 * @param {Array<{ updatedAt: Date }>} input.pendingOverrides          the student's pending OverrideRequests
 * @returns {{ workflowStatus: string, blockingStep: string }}
 */
export function deriveWorkflowStatus({ schedule, pendingOverrides = [] }) {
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

    switch (schedule.status) {
        case "draft":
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
