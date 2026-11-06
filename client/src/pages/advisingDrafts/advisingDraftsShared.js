// Shared by the advising draft editor and the student's Schedule tab (Reqs 62, 70, 74, 75).

// Advisors in the advising system and Coordinators build advising drafts. Administrators only read schedules.
export const DRAFT_ROLES = ["advisor", "coordinator"];

export const SESSION_GROUPS = [
    { key: "lectures", label: "Lectures" },
    { key: "tutorials", label: "Tutorials" },
    { key: "labs", label: "Labs" },
];

export function canBuildDrafts(permissionRole, student) {
    return DRAFT_ROLES.includes(permissionRole) && student?.studentType === "advising";
}

export function draftEditorPath(basePath, studentId, scheduleId) {
    return `${basePath}/${studentId}/schedule/drafts/${scheduleId}`;
}

export function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

export function courseLabel(course) {
    return `${course.canonicalCode} — ${course.title}`;
}

export function formatCredits(creditHours) {
    return `${creditHours} credit ${creditHours === 1 ? "hour" : "hours"}`;
}

export function formatSessionTime(session) {
    return `${session.day} ${session.startTime}–${session.endTime}`;
}

export function formatRemaining(session) {
    if (session.isFull) return "Full";
    return `${session.remainingCapacity} of ${session.maxCapacity} seats left`;
}
