/**
 * Req 122: the coordinator's pending-work view of every student.
 *
 * Nothing here is stored. Each student's workflow status and blocking step come from
 * utils/workflowStatus.js, so the dashboard, the student directory (Req 6) and a student's
 * own profile can never disagree, and no advisor can overwrite a status because there is no
 * field to overwrite.
 */

export const PENDING_WORK_GROUP_BY = ["studentType", "requestType", "advisor"];

/**
 * The statuses where someone on staff owes an action.
 *
 * Deliberately keyed off the workflow status rather than parsed out of the blockingStep
 * sentence, which is prose meant for people to read.
 *
 * Excluded on purpose:
 *  - the states that wait on the student (Ready for Student Review, the three Awaiting
 *    settlement states) or on nobody (Deferred to Next Installment, Processed,
 *    Schedule Assigned);
 *  - every swap state, because a swap waits for another student, never for staff. Swaps
 *    still appear on the dashboard, as Req 122 requires, just never as work to do.
 *  - "Ready to Process" (Member 8's Req 81) and "Reopened" (Member 3's Req 82) are listed in
 *    the shared WORKFLOW_STATUSES filter; "Reopened" is derivable today and is staff work,
 *    "Ready to Process" is not derivable yet and is left out until Req 81 lands.
 */
export const AWAITING_STAFF_ACTION = new Set([
    "Not Started",
    "Draft",
    "Reopened",
    "Change Request Pending",
    "Pending Approval",
]);

export const isAwaitingStaffAction = (workflowStatus) => AWAITING_STAFF_ACTION.has(workflowStatus);

/** The kinds of request a student can have in flight, for the "request type" grouping. */
const REQUEST_TYPE_LABELS = {
    override: "Override requests",
    extra_hours: "Extra-hours requests",
    swap: "Whole-schedule swaps",
    none: "No open request",
};

/**
 * Which request types a student currently has in flight. A student can appear under more
 * than one, so the request-type grouping counts students per type, not students overall.
 */
export function requestTypesFor({ pendingOverrides = [], extraHoursRequests = [], openSwapRequests = [] }) {
    const types = [];
    if (pendingOverrides.length > 0) types.push("override");
    if (extraHoursRequests.length > 0) types.push("extra_hours");
    if (openSwapRequests.length > 0) types.push("swap");
    return types.length > 0 ? types : ["none"];
}

const STUDENT_TYPE_LABELS = { advising: "Advising students", normal: "Normal students" };

/**
 * Groups the rows for one grouping dimension.
 *
 * `filter` is the student-directory query that reproduces the group, so the dashboard can
 * link to the exact rows it counted. It is null when the directory cannot reproduce the
 * group, rather than a filter that would quietly show something else: the directory has no
 * staff-side request-type filter, so request-type groups link nowhere.
 */
export function groupPendingWork(rows, groupBy) {
    if (groupBy === "requestType") {
        return Object.keys(REQUEST_TYPE_LABELS)
            .map((key) => ({
                key,
                label: REQUEST_TYPE_LABELS[key],
                filter: null,
                students: rows.filter((row) => row.requestTypes.includes(key)),
            }))
            .filter((group) => group.students.length > 0)
            .map(withCounts);
    }

    if (groupBy === "advisor") {
        const byAdvisor = new Map();
        for (const row of rows) {
            const key = row.advisor ? String(row.advisor._id) : "none";
            if (!byAdvisor.has(key)) {
                byAdvisor.set(key, {
                    key,
                    label: row.advisor ? row.advisor.fullName : "No advisor assigned",
                    filter: { advisor: key },
                    students: [],
                });
            }
            byAdvisor.get(key).students.push(row);
        }
        // Students with no advisor first: that is the group a coordinator acts on.
        return [...byAdvisor.values()]
            .sort((a, b) => (a.key === "none" ? -1 : b.key === "none" ? 1 : a.label.localeCompare(b.label)))
            .map(withCounts);
    }

    return ["advising", "normal"]
        .map((key) => ({
            key,
            label: STUDENT_TYPE_LABELS[key],
            filter: { studentType: key },
            students: rows.filter((row) => row.studentType === key),
        }))
        .filter((group) => group.students.length > 0)
        .map(withCounts);
}

/** Students needing action first, then the most recently changed, so the top of each group is the work. */
function withCounts(group) {
    const students = [...group.students].sort((a, b) => {
        if (a.awaitingAction !== b.awaitingAction) return a.awaitingAction ? -1 : 1;
        return new Date(b.lastUpdatedAt ?? 0) - new Date(a.lastUpdatedAt ?? 0);
    });
    return {
        key: group.key,
        label: group.label,
        filter: group.filter,
        count: students.length,
        awaitingAction: students.filter((row) => row.awaitingAction).length,
        students,
    };
}
