// Shared by the advising draft editor and the student's Schedule tab (Reqs 62, 70, 74, 75, 76).

// Advisors in the advising system and Coordinators build advising drafts. Administrators only read schedules.
export const DRAFT_ROLES = ["advisor", "coordinator"];

// `key` names the list in the Req 75 sessions response, `field` the entry field Req 76 writes.
export const SESSION_GROUPS = [
    { key: "lectures", label: "Lectures", type: "lecture", field: "lectureSlot" },
    { key: "tutorials", label: "Tutorials", type: "tutorial", field: "tutorialSlot" },
    { key: "labs", label: "Labs", type: "lab", field: "labSlot" },
];

// A save or assignment refused because someone else wrote the draft first.
export const STALE_STATUS = 409;
export const STALE_TEXT = "Someone else saved this draft";

function overlaps(a, b) {
    return a.day === b.day && a.startTime < b.endTime && b.startTime < a.endTime;
}

/**
 * Req 76 preview: overlaps between the sessions chosen for one course (from its Req 75 sessions
 * response) and with the student's other assigned sessions. The server repeats this check.
 */
export function findChoiceClashes(sessionsResponse, choice, courseCode, otherSessions) {
    // A group is chosen with every meeting it has (D02).
    const chosen = SESSION_GROUPS.flatMap(({ key, type, field }) => {
        const session = sessionsResponse[key].find((item) => item.slotId === choice[field]);
        return session ? meetingsOf(session).map((meeting) => ({ ...meeting, label: `${courseCode} ${type}` })) : [];
    });
    const others = otherSessions.map((session) => ({ ...session, label: `${session.courseCode} ${session.type}` }));
    const messages = [];
    chosen.forEach((first, index) => {
        for (const second of [...chosen.slice(index + 1), ...others]) {
            if (overlaps(first, second)) {
                messages.push(`${first.label} and ${second.label} overlap on ${first.day} (${first.startTime}–${first.endTime} and ${second.startTime}–${second.endTime}).`);
            }
        }
    });
    return messages;
}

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

export function meetingsOf(session) {
    return session.meetings?.length ? session.meetings : [session];
}

/** "Sunday 08:15–09:45", or every meeting of a group that meets more than once a week. */
export function formatSessionTime(session) {
    return meetingsOf(session)
        .map((meeting) => `${meeting.day} ${meeting.startTime}–${meeting.endTime}${meeting.isBiweekly && session.meetings?.length > 1 ? " (every other week)" : ""}`)
        .join(" and ");
}

export function formatRemaining(session) {
    if (session.isFull) return "Full";
    return `${session.remainingCapacity} of ${session.maxCapacity} seats left`;
}
