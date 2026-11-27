// Labels, formatters and role-specific API paths shared by the student list and workspace.

export const SCHEDULE_STATUS_LABELS = {
    not_started: "Not started",
    draft: "Draft",
    ready_for_student_review: "Ready for student review",
    processed: "Processed",
};

export const REQUEST_TYPE_LABELS = {
    capacity: "Capacity",
    prerequisite: "Prerequisite",
    time_conflict: "Time conflict",
};

export const WORKFLOW_STATUSES = [
    "Not Started",
    "Schedule Assigned",
    "Swap Request Open",
    "Swap Completed",
    "Swap Withdrawn",
    "Swap Expired",
    "Draft",
    "Ready for Student Review",
    "Change Request Pending",
    "Pending Approval",
    "Awaiting Payment Choice",
    "Awaiting Payment",
    "Awaiting Installment Confirmation",
    "Deferred to Next Installment",
    "Ready to Process",
    "Processed",
    "Reopened",
];

const WORKFLOW_BADGE_CLASSES = {
    Processed: "badge-success",
    "Schedule Assigned": "badge-success",
    "Swap Completed": "badge-success",
    Draft: "badge-warning",
    "Change Request Pending": "badge-warning",
    "Swap Request Open": "badge-warning",
    "Pending Approval": "badge-warning",
    "Awaiting Payment Choice": "badge-warning",
    "Awaiting Payment": "badge-warning",
    "Awaiting Installment Confirmation": "badge-warning",
    "Deferred to Next Installment": "badge-success",
    "Ready for Student Review": "badge-accent",
};

/** Sentence case for display ("Ready for student review"). The stored value stays the filter key. */
export function workflowLabel(workflowStatus) {
    if (!workflowStatus) return "Not recorded";
    const text = String(workflowStatus);
    return text.charAt(0) + text.slice(1).toLowerCase();
}

export function workflowBadgeClass(workflowStatus) {
    return `badge ${WORKFLOW_BADGE_CLASSES[workflowStatus] ?? ""}`.trim();
}

// Advisors reach students through the advising API, which also checks they are in the advising system.
export function getStudentArea(permissionRole) {
    return permissionRole === "advisor"
        ? { basePath: "/advisor/students", endpoint: "/advising-students" }
        : { basePath: "/staff/students", endpoint: "/students" };
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatDateTime(value) {
    if (!value) return "Not recorded";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Not recorded" : dateTimeFormat.format(date);
}

export function formatTerm(academicTerm) {
    if (!academicTerm || typeof academicTerm !== "object") return "No term recorded";
    return [academicTerm.season, academicTerm.academicYear].filter(Boolean).join(" ") || "No term recorded";
}

export function formatPreference(item) {
    const range = item.startTime && item.endTime ? `${item.startTime}–${item.endTime}` : null;
    switch (item.type) {
        case "preferred_day":
            return `Prefers ${item.day ?? "a day"}`;
        case "avoided_day":
            return `Avoids ${item.day ?? "a day"}`;
        case "preferred_time_range":
            return `Prefers ${[item.day, range].filter(Boolean).join(" ") || "a time range"}`;
        case "avoided_time_range":
            return `Avoids ${[item.day, range].filter(Boolean).join(" ") || "a time range"}`;
        case "preferred_group":
            return `Prefers group ${item.groupNumber ?? "-"}`;
        case "desired_day_off":
            return `Wants ${item.day ?? "a day"} off`;
        default:
            return item.type;
    }
}
