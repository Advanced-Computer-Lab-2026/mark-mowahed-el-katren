// Labels and formatters shared by the advising-students list (reqs 50-52) and details (req 53) pages.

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

const WORKFLOW_BADGE_CLASSES = {
    "Not Started": "",
    Draft: "badge-warning",
    "Ready for Student Review": "badge-accent",
    "Change Request Pending": "badge-warning",
    "Pending Approval": "badge-warning",
    "Awaiting Payment Choice": "badge-accent",
    "Awaiting Payment": "badge-warning",
    "Awaiting Installment Confirmation": "badge-warning",
    "Deferred to Next Installment": "badge-success",
    Processed: "badge-success",
};

export function workflowBadgeClass(workflowStatus) {
    return `badge ${WORKFLOW_BADGE_CLASSES[workflowStatus] ?? ""}`.trim();
}

export function initials(fullName) {
    return fullName
        .split(" ")
        .map((part) => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatDateTime(value) {
    if (!value) return "-";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "-" : dateTimeFormat.format(date);
}

export function formatTerm(academicTerm) {
    if (!academicTerm || typeof academicTerm !== "object") return "-";
    return [academicTerm.academicYear, academicTerm.season].filter(Boolean).join(" · ") || "-";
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
