/**
 * Derives a student's workflow status and blocking step.
 * The status is calculated from stored schedule/request data and is never set
 * manually by an advisor (req 6, 50).
 *
 * Current data supports normal-student states Not Started and Schedule Assigned,
 * plus advising-student states Not Started, Draft, Ready for Student Review,
 * Change Request Pending and Processed.
 * Pending Approval, Awaiting Payment Choice, Deferred to Next Installment,
 * Ready to Process and Reopened need Sprint 2 data; extend this function when
 * those models exist.
 *
 * @param {object} input
 * @param {{ status: string, scheduleType?: string, updatedAt: Date } | null} input.schedule  the student's latest StudentSchedule
 * @param {Array<{ updatedAt: Date }>} input.pendingOverrides          the student's pending OverrideRequests
 * @param {string} [input.studentType="advising"]                      normal or advising
 * @returns {{ workflowStatus: string, blockingStep: string }}
 */
export function deriveWorkflowStatus({ schedule, pendingOverrides = [], studentType = "advising" }) {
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
