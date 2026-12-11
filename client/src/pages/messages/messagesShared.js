const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export const SUBJECT_MAX = 160;
export const BODY_MAX = 2000;
export const SELECTED_MAX = 50;

export const AUDIENCE_OPTIONS = [
    ["advising_students", "All advising students"],
    ["advisors", "All advisors in the advising system"],
    ["advisor_students", "Students of one advisor"],
    ["selected", "Specific people"],
];

// Who writes new messages, and the choices each has (the server checks both again).
export const COMPOSE_ROLES = ["coordinator", "advisor", "advising_student", "normal_student"];

export function canCompose(permissionRole) {
    return COMPOSE_ROLES.includes(permissionRole);
}

export function audienceOptionsFor(permissionRole) {
    if (permissionRole === "coordinator") return AUDIENCE_OPTIONS;
    if (permissionRole === "advisor") return [["advisor_students", "All my students"], ["selected", "Specific people"]];
    return [["selected", "Specific people"]];
}

// The people search covers, for the picker's hint.
export function recipientHint(permissionRole) {
    if (permissionRole === "advising_student") return "Other students, and your advisor.";
    if (permissionRole === "normal_student") return "Other students.";
    return "Students, advisors and coordinators.";
}

export function audienceText(message) {
    if (message.audience === "advisor_students") return `Students of ${message.advisorName}`;
    if (message.audience === "selected") return "Specific people";
    if (message.audience === "reply") return message.recipientName ? `Reply to ${message.recipientName}` : "Reply";
    return Object.fromEntries(AUDIENCE_OPTIONS)[message.audience] ?? "";
}

export function peopleCount(count) {
    return count === 1 ? "1 person" : `${count} people`;
}

const ROLE_TEXT = { advisor: "Advisor", coordinator: "Coordinator", administrator: "Administrator", student: "Student" };

export function roleText(person) {
    // The server marks a student's own advisor, listed first in their search.
    if (person.isYourAdvisor) return "Your advisor";
    if (person.role === "student" && person.studentType === "advising") return "Advising student";
    return ROLE_TEXT[person.role] ?? "";
}

// Direct conversations (Sprint 3): any active person can write to any other, so everyone has the tab.
export const CONVERSATIONS_PATH = "/messages/conversations";
export const REPORTS_PATH = "/messages/reports";
export const PEOPLE_SEARCH_MIN = 2;
export const REPORT_REASON_MAX = 1000;
export const REVIEW_NOTE_MAX = 1000;
// Coordinators and administrators review reported messages.
export const REPORT_REVIEW_ROLES = ["coordinator", "administrator"];

// Read or written conversations change the unread counts the tab and the list show.
export const CONVERSATIONS_CHANGED_EVENT = "conversations-changed";

export function announceConversationsChange(source = "") {
    window.dispatchEvent(new CustomEvent(CONVERSATIONS_CHANGED_EVENT, { detail: { source } }));
}

// A report decided or filed changes the staff Reports tab's count.
export const REPORTS_CHANGED_EVENT = "message-reports-changed";

export function announceReportsChange() {
    window.dispatchEvent(new CustomEvent(REPORTS_CHANGED_EVENT));
}

export function conversationPath(conversationId) {
    return `${CONVERSATIONS_PATH}/${conversationId}`;
}

/** Why a conversation can't take new messages, or "" when it can. */
export function conversationBlockedText(conversation) {
    if (conversation.blockedByMe) return "You blocked this person";
    if (conversation.blockedYou) return "Messages are blocked";
    if (conversation.peerActive === false) return "Account inactive";
    return "";
}

export function formatDateTime(value) {
    return value ? dateTimeFormat.format(new Date(value)) : "";
}

export function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}
