// Where a notification's "Open" link goes, per role (2026-11-27). A notification is never the only
// place a decision or pending item lives: this points at the record (or its list) that holds it.
// Only routes the role may open are returned; anything unknown returns null and shows no link.

const STUDENT = {
    graduation_plan: () => "/student/graduation-plan",
    exit_exam_request: () => "/student/graduation-plan",
    slot_change_request: () => "/student/slot-changes",
    extra_hours_request: (id) => `/student/extra-hours/${id}`,
};

const BY_ROLE = {
    // Swap alerts (Sprint 3, Member 7): opens the alerted request at the top of Swap requests.
    normal_student: {
        swap_request: (id) => `/student?swapRequest=${encodeURIComponent(id)}`,
    },
    advisor: {
        advisor_handover: (id) => `/advisor/students/${id}/handover`,
        graduation_plan: (id) => `/advisor/graduation-plans/${id}`,
        slot_change_request: (id) => `/staff/slot-changes/${id}`,
        // An existing redirect finds the request's student and opens it in their record.
        extra_hours_request: (id) => `/advisor/extra-hours/${id}`,
    },
    coordinator: {
        extra_hours_request: (id) => `/coordinator/extra-hours/${id}`,
        graduation_plan: (id) => `/coordinator/graduation-plans/${id}`,
        exit_exam_request: (id) => `/coordinator/graduation-plans/exit-exams/${id}`,
        slot_change_request: (id) => `/staff/slot-changes/${id}`,
        MandatoryCourseRemovalRequest: (id) => `/coordinator/removal-requests/${id}`,
    },
};

// Fallbacks by notification type prefix, when the notification names no record.
const TYPE_FALLBACKS = {
    advising_student: [
        ["graduation_plan", "/student/graduation-plan", "Open graduation plan"],
        ["exit_exam", "/student/graduation-plan", "Open graduation plan"],
        ["slot_change", "/student/slot-changes", "Open slot changes"],
        ["override_request", "/student#course-exceptions", "Open course exceptions"],
        ["extra_hours", "/student/extra-hours", "Open extra hours"],
        ["payment", "/student/wallet", "Open wallet"],
        ["refund", "/student/wallet", "Open wallet"],
        ["probation", "/student/history", "Open academic history"],
        ["advising", "/student", "Open my schedule"],
        ["advisor_", "/student", "Open my schedule"],
        ["swap", "/student", "Open my schedule"],
    ],
    normal_student: [["", "/student", "Open my schedule"]],
    advisor: [
        ["extra_hours", "/advisor", "Open dashboard"],
        ["exit_exam", "/advisor/graduation-plans", "Open graduation plans"],
        ["graduation_plan", "/advisor/graduation-plans", "Open graduation plans"],
        ["slot_change", "/staff/slot-changes", "Open slot-change requests"],
        ["override_request", "/staff/slot-changes", "Open slot-change requests"],
        ["mandatory_removal", "/advisor/students", "Open students"],
        ["student_assigned", "/advisor/students", "Open students"],
        ["advising", "/advisor/students", "Open students"],
    ],
    coordinator: [
        ["extra_hours", "/coordinator/extra-hours", "Open extra-hours requests"],
        ["exit_exam", "/coordinator/graduation-plans/exit-exams", "Open exit-exam requests"],
        ["graduation_plan", "/coordinator/graduation-plans", "Open graduation plans"],
        ["slot_change", "/staff/slot-changes", "Open slot-change requests"],
        ["override_request", "/staff/slot-changes", "Open slot-change requests"],
        ["mandatory_removal", "/coordinator/removal-requests", "Open removal requests"],
    ],
    administrator: [
        ["extra_hours", "/staff/extra-hours-financials", "Open extra-hours financials"],
        ["payment", "/staff/extra-hours-financials", "Open extra-hours financials"],
        ["refund", "/staff/extra-hours-financials", "Open extra-hours financials"],
    ],
};

const RECORD_LABELS = {
    swap_request: "Open swap request",
    advisor_handover: "Open handover",
    graduation_plan: "Open graduation plan",
    exit_exam_request: "Open exit-exam request",
    slot_change_request: "Open request",
    MandatoryCourseRemovalRequest: "Open removal request",
    extra_hours_request: "Open extra-hours request",
};

// Carpooling (Member 8): students open the carpool tab that holds the record. Driver-facing events
// (a seat request, an answer to an invitation, a passenger leaving) open Drive; the rest, which a
// passenger acts on, open My journeys. Both normal and advising students use these.
const CARPOOL_DRIVE_TYPES = new Set([
    "carpool_booking_requested",
    "carpool_booking_withdrawn",
    "carpool_invitation_accepted",
    "carpool_invitation_declined",
]);

function carpoolDestination(type) {
    if (!type.startsWith("carpool_")) return null;
    return CARPOOL_DRIVE_TYPES.has(type)
        ? { to: "/student/carpool/drive", label: "Open Drive" }
        : { to: "/student/carpool/journeys", label: "Open My journeys" };
}

/** `{ to, label }` for a notification, or null when there is no sensible destination for this role. */
export function notificationDestination(notification, permissionRole) {
    const { relatedResource, relatedResourceId, type = "" } = notification;
    if (type === "direct_message" && relatedResourceId) {
        return { to: `/messages/conversations/${relatedResourceId}`, label: "Open conversation" };
    }
    if (permissionRole === "normal_student" || permissionRole === "advising_student") {
        const carpool = carpoolDestination(type);
        if (carpool) return carpool;
    }
    if (permissionRole === "advising_student" && relatedResource && STUDENT[relatedResource]) {
        return { to: STUDENT[relatedResource](relatedResourceId), label: RECORD_LABELS[relatedResource] };
    }
    // Advisors open exit-exam and removal requests inside the student's record; the server supplies the student.
    if (permissionRole === "advisor" && notification.relatedStudentId) {
        if (relatedResource === "exit_exam_request") return { to: `/advisor/students/${notification.relatedStudentId}/graduation-plan`, label: "Open student's graduation plan" };
        if (relatedResource === "MandatoryCourseRemovalRequest") return { to: `/advisor/students/${notification.relatedStudentId}/mandatory-courses/${relatedResourceId}`, label: RECORD_LABELS[relatedResource] };
    }
    const byRecord = BY_ROLE[permissionRole]?.[relatedResource];
    if (byRecord && relatedResourceId) return { to: byRecord(relatedResourceId), label: RECORD_LABELS[relatedResource] };
    const fallback = (TYPE_FALLBACKS[permissionRole] ?? []).find(([prefix]) => type.startsWith(prefix));
    return fallback ? { to: fallback[1], label: fallback[2] } : null;
}
