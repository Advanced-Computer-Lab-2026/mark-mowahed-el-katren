/**
 * Shared swap-request status rules (Reqs 35-39).
 *
 * Every route, the coordinator dashboard and workflowStatus.js read status through this
 * file, so no two screens can disagree about what a request means.
 *
 * "Expired" is derived, never stored: a request still `open` after its term's
 * swapDeadline reads as expired everywhere, with no scheduled job to run late or fail.
 * The stored status stays `open`, so a deadline that is corrected later takes effect
 * immediately and nothing needs repairing.
 */

export const SWAP_EFFECTIVE_STATUSES = ["open", "completed", "withdrawn", "expired"];

/** Matches the workflow labels already used in students.controller.js and studentsShared.js. */
export const SWAP_STATUS_LABELS = {
    open: "Swap Request Open",
    completed: "Swap Completed",
    withdrawn: "Swap Withdrawn",
    expired: "Swap Expired",
};

/** Whether the term's swap deadline has passed. A term without one never expires. */
export function isSwapDeadlinePassed(term, now = new Date()) {
    const deadline = term?.swapDeadline;
    if (!deadline) {
        return false;
    }
    return new Date(deadline).getTime() < now.getTime();
}

/**
 * The status to show and to act on.
 *
 * `term` must be the request's AcademicTerm, populated or separately loaded. Without it
 * the stored status is returned unchanged, so callers that mutate a request must check
 * the deadline themselves rather than relying on this returning "expired".
 *
 * @returns {"open"|"completed"|"withdrawn"|"expired"}
 */
export function effectiveSwapStatus(request, term, now = new Date()) {
    if (request?.status !== "open") {
        return request?.status ?? "open";
    }
    return isSwapDeadlinePassed(term, now) ? "expired" : "open";
}

export function swapStatusLabel(effectiveStatus) {
    return SWAP_STATUS_LABELS[effectiveStatus] ?? effectiveStatus;
}

/** An open request before its deadline is the only one a student can act on. */
export function isSwapRequestActionable(request, term, now = new Date()) {
    return effectiveSwapStatus(request, term, now) === "open";
}

/**
 * The shared response shape for one swap request, used by Reqs 35, 36, 37 and 38 so every
 * screen shows the same fields and no route can leak an identity by accident.
 *
 * It deliberately never emits `requester` or `completedBy`: the two students in a swap stay
 * anonymous to each other, so the only safe place to enforce that is here, once.
 *
 * `term` must be the request's AcademicTerm, or the status cannot report "expired" and
 * `swapDeadline` is null. `viewer` decides `canWithdraw`, which is true only for the
 * requester's own still-open request (Req 39).
 */
export function serializeSwapRequest(request, term, { viewer } = {}) {
    const status = effectiveSwapStatus(request, term);
    const requesterId = request.requester?._id ?? request.requester;
    const isRequester = Boolean(viewer && requesterId && String(requesterId) === String(viewer._id));

    return {
        _id: request._id,
        status,
        statusLabel: swapStatusLabel(status),
        academicTerm: request.academicTerm,
        swapDeadline: term?.swapDeadline ?? null,
        currentGroup: request.currentGroup,
        courseCodes: request.courseCodes,
        currentSessions: request.currentSessions,
        desiredGroups: request.desiredGroups,
        createdAt: request.createdAt,
        completedAt: request.completedAt,
        completedIntoGroup: request.completedIntoGroup,
        withdrawnAt: request.withdrawnAt,
        withdrawnReason: request.withdrawnReason,
        canWithdraw: isRequester && status === "open",
    };
}

/**
 * The sentence to return with a 409 when a request can no longer change, so withdrawing
 * (Req 39) and completing (Req 37) refuse a stale tab with identical wording.
 * Returns null while the request is still actionable.
 */
export function swapRequestConflictMessage(effectiveStatus) {
    switch (effectiveStatus) {
        case "completed":
            return "This swap request was already completed.";
        case "withdrawn":
            return "This swap request was already withdrawn.";
        case "expired":
            return "This swap request expired when the swap deadline passed.";
        default:
            return null;
    }
}
