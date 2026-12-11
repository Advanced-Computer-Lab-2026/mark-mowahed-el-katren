import { conversationPath } from "./messagesShared.js";

// Fired whenever inbox items change read state, so the bell and the inbox stay in step.
export const NOTIFICATIONS_CHANGED_EVENT = "notifications-changed";

export const INBOX_PATH = "/messages/inbox";

const ROLE_NAMES = {
    student: "Student",
    advisor: "Advisor",
    coordinator: "Coordinator",
    administrator: "Administrator",
};

const shortDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const longDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const time = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });

/** `source` lets the part that made the change skip reloading itself. */
export function announceInboxChange(source = "") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGED_EVENT, { detail: { source } }));
}

/** Automatic notifications have no person behind them; they come from the system. */
export function senderName(item) {
    return item.senderName || "GUC Scheduling";
}

export function senderRole(item) {
    return ROLE_NAMES[item.senderRole] ?? "";
}

export function initials(name) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("");
}

export function isPersonalMessage(item) {
    return item.relatedResource === "AdvisingMessage";
}

export function typeLabel(item) {
    if (item.type === "coordinator_message" || item.type === "message") return "Message";
    if (item.type === "message_reply") return "Reply";
    const text = item.type.replaceAll("_", " ");
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Today shows the time, older items the date, like a mail app. */
export function listDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toDateString() === new Date().toDateString() ? time.format(date) : shortDate.format(date);
}

export function fullDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : longDate.format(date);
}

export function preview(text, length = 120) {
    const flat = String(text ?? "").replace(/\s+/g, " ").trim();
    return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat;
}

/** The swap request a swap_watch_match alert names, opened on My schedule. */
export function swapRequestAlertPath(requestId) {
    return `/student?swapRequest=${encodeURIComponent(requestId)}`;
}

/** The button text for a notification's related page. */
export function relatedLinkLabel(item) {
    if (item.relatedResource === "advisor_handover") return "Open handover";
    if (item.relatedResource === "swap_request") return "Open swap request";
    if (item.relatedResource === "Conversation") return "Open conversation";
    return "Open the related page";
}

/**
 * Where the thing a notification is about can be opened, for this role. Only pages the role can
 * open are linked; anything else has no link rather than a link to a refusal.
 */
export function relatedLink(item, permissionRole) {
    const id = item.relatedResourceId;
    // Direct messages (Sprint 3): every role can open its own conversations.
    if (item.relatedResource === "Conversation" && id) return conversationPath(id);
    const links = {
        coordinator: {
            graduation_plan: id && `/coordinator/graduation-plans/${id}`,
            exit_exam_request: id && `/coordinator/graduation-plans/exit-exams/${id}`,
            MandatoryCourseRemovalRequest: id && `/coordinator/removal-requests/${id}`,
            slot_change_request: id && `/staff/slot-changes/${id}`,
        },
        advisor: {
            advisor_handover: id && `/advisor/students/${id}/handover`,
            graduation_plan: id && `/advisor/graduation-plans/${id}`,
            slot_change_request: id && `/staff/slot-changes/${id}`,
        },
        // Swap alerts (Sprint 3, Member 7): the request opens at the top of Swap requests,
        // completable if it still fits, or with the reason it has closed.
        normal_student: {
            swap_request: id && swapRequestAlertPath(id),
        },
        advising_student: {
            graduation_plan: "/student/graduation-plan",
            exit_exam_request: "/student/graduation-plan",
            slot_change_request: "/student/slot-changes",
            student_schedule: "/student",
        },
    };
    if (item.type?.startsWith("extra_hours_")) {
        if (permissionRole === "advising_student") return "/student/extra-hours";
        if (permissionRole === "coordinator") return "/coordinator";
    }
    return links[permissionRole]?.[item.relatedResource] || null;
}
