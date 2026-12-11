/**
 * The site-wide rule: every action reports its result in a popup for a few seconds, green when
 * it worked and red when it failed. axiosClient calls the two report functions below for every
 * request that changes something, so pages do nothing. To name a new action, add it to RULES;
 * one that isn't listed still gets a general message.
 *
 * A request can opt out with { feedback: false }, for calls the person didn't make themselves.
 */

const DETAIL_LIMIT = 160;
// A little longer than the exit in motion.css, so it always finishes.
const EXIT_MS = 220;

/* ---------- The popups on screen (drawn by components/ActionFeedback.jsx) ---------- */

let items = [];
let nextId = 1;
const listeners = new Set();

function update(next) {
    items = next;
    listeners.forEach((listener) => listener());
}

export function subscribeToFeedback(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function getFeedback() {
    return items;
}

/**
 * Plays the exit first; the popup is gone once it ends. `replaced` means a newer result took its
 * place, which leaves differently (motion.css).
 */
export function dismissFeedback(id, { replaced = false } = {}) {
    if (!items.some((item) => item.id === id && !item.leaving)) return;
    update(items.map((item) => (item.id === id ? { ...item, leaving: true, replaced } : item)));
    window.setTimeout(() => update(items.filter((item) => item.id !== id)), EXIT_MS);
}

function shorten(text) {
    const flat = String(text ?? "").replace(/\s+/g, " ").trim();
    if (flat.length <= DETAIL_LIMIT) return flat;
    const cut = flat.slice(0, DETAIL_LIMIT);
    const lastSpace = cut.lastIndexOf(" ");
    return `${cut.slice(0, lastSpace > DETAIL_LIMIT / 2 ? lastSpace : DETAIL_LIMIT)}...`;
}

/** For the few actions that don't go through axiosClient, such as a file made in the browser. */
export function showFeedback({ tone = "success", title, detail = "" }) {
    const shortDetail = shorten(detail);
    const same = items.find((item) => !item.leaving && item.tone === tone && item.title === title && item.detail === shortDetail);
    if (same) {
        // The same result again nudges the popup already there instead of stacking up.
        update(items.map((item) => (item === same ? { ...item, repeats: item.repeats + 1 } : item)));
        return;
    }
    // One result at a time (2026-11-27, on user instruction): a new one sends the one on screen away.
    const current = items.filter((item) => !item.leaving);
    update([{ id: nextId++, tone, title, detail: shortDetail, repeats: 0, leaving: false, replaced: false }, ...items]);
    current.forEach((item) => dismissFeedback(item.id, { replaced: true }));
}

/* ---------- What each action is called ---------- */

const made = (success, failure) => ({ success, failure });
const saved = (thing) => made(`${thing} saved`, `Saving ${thing.toLowerCase()} failed`);

function decided(thing, field = "decision") {
    const approves = (body) => ["approve", "approved", "accepted"].includes(body?.[field]);
    return made(
        ({ body }) => `${thing} ${approves(body) ? "approved" : "rejected"}`,
        ({ body }) => (approves(body) ? "Approval failed" : "Rejection failed"),
    );
}

// A payment request can answer normally while the payment itself failed, so its status decides.
function paymentResult({ data }) {
    const { status, failureReason } = data?.payment ?? {};
    if (status === "succeeded") return "Transaction successful";
    if (status === "failed") return { tone: "error", title: "Transaction failed", detail: failureReason };
    if (status === "cancelled") return { tone: "success", title: "Payment cancelled" };
    return null;
}

// Without an answer nobody knows whether the money moved, so it must not be called a failure.
function paymentFailure({ response }) {
    if (response) return "Transaction failed";
    return { title: "Transaction not confirmed", detail: "We could not reach the server. Check the payment status before trying again." };
}

const RULES = Object.entries({
    "POST /auth/login": made("Signed in", "Sign-in failed"),
    // Signing out always ends the session in this browser, even if the server can't be reached.
    "POST /auth/logout": made("Signed out", null),
    "POST /auth/forgot-password": made("Reset code requested", "Reset code request failed"),
    "POST /auth/reset-password": made("Password reset", "Password reset failed"),

    "POST /extra-hours/requests/:id/payments/wallet": made(
        ({ data }) => (data?.replayed ? { tone: "info", title: "Already paid", detail: data.message } : "Transaction successful"),
        paymentFailure,
    ),
    "POST /extra-hours/requests/:id/payments/gateway": made(paymentResult, paymentFailure),
    "POST /extra-hours/requests/:id/payments/:id/check": made(
        (result) => paymentResult(result) ?? { tone: "info", title: "Payment not finished yet" },
        "Payment check failed",
    ),
    "POST /extra-hours/requests/:id/payments/:id/cancel": made(
        (result) => paymentResult(result) ?? { tone: "info", title: "Payment not cancelled yet" },
        "Payment cancellation failed",
    ),
    "POST /extra-hours/financial-records/:id/reverse": made("Financial reversal successful", "Financial reversal failed"),
    // Works out the price for the form, which shows the answer itself.
    "POST /extra-hours/requests/preview": made(null, null),
    "POST /extra-hours/requests": made("Extra-hours request submitted", "Extra-hours request failed"),
    "POST /extra-hours/requests/:id/withdraw": made("Extra-hours request withdrawn", "Withdrawal failed"),
    "POST /extra-hours/requests/:id/settlement-choice": made("Settlement option confirmed", "Confirming the settlement option failed"),
    "POST /extra-hours/requests/:id/deferred-confirmation": made("Added to your next installment", "Adding the charge to your installment failed"),
    "PUT /extra-hours/requests/:id/decision": decided("Extra-hours request", "action"),

    "POST /terms": made("Academic term created", "Term creation failed"),
    "PUT /terms/:id": made("Academic term updated", "Term update failed"),

    "POST /courses/import": made("Courses imported", "Course import failed"),
    "POST /courses": made("Course created", "Course creation failed"),
    "PUT /courses/:id": made("Course updated", "Course update failed"),
    "DELETE /courses/:id": made("Course deleted", "Course deletion failed"),

    "POST /offerings/copy": made(
        ({ data }) => (data?.copied?.length ? "Offerings copied" : { tone: "info", title: "No offerings copied" }),
        "Copying offerings failed",
    ),
    "POST /offerings": made("Offering created", "Offering creation failed"),
    "PUT /offerings/:id/publish": made("Offering published", "Publishing failed"),
    "PUT /offerings/:id/unpublish": made("Offering unpublished", "Unpublishing failed"),
    "PUT /offerings/:id": made("Offering updated", "Offering update failed"),
    "DELETE /offerings/:id/slots/:id": made("Session deleted", "Session deletion failed"),
    "DELETE /offerings/:id": made("Offering deleted", "Offering deletion failed"),

    "POST /schedule-groups": made(({ body }) => (body?.status === "published" ? "Schedule group published" : "Schedule group draft saved"), "Saving schedule group failed"),
    "PUT /schedule-groups/:id": made(({ body }) => {
        // The record page sends only the status; the editor sends the whole group.
        if (body?.entries) return "Schedule group saved";
        return body?.status === "published" ? "Schedule group published" : "Schedule group moved to draft";
    }, "Schedule group update failed"),
    "DELETE /schedule-groups/:id": made("Schedule group deleted", "Schedule group deletion failed"),

    "POST /advising-schedules/students/:id": made("Draft schedule created", "Draft creation failed"),
    "PUT /advising-schedules/:id/bachelor-project": made("Bachelor project saved", "Saving the bachelor project failed"),
    "DELETE /advising-schedules/:id/bachelor-project": made("Bachelor project removed", "Removing the bachelor project failed"),
    "PUT /advising-schedules/:id/offerings/:id/sessions": saved("Sessions"),
    "PUT /advising-schedules/:id": saved("Draft schedule"),
    "POST /advising-schedules/:id/reopen": made("Schedule reopened", "Reopening the schedule failed"),
    "POST /advising-schedules/:id/ready-for-review": made("Schedule ready for student review", "Marking the schedule ready failed"),
    "POST /advising-schedules/:id/process": made("Schedule processed", "Processing the schedule failed"),
    "POST /schedule-suggestions/:id": made(
        ({ data }) => (data?.options?.length ? "Schedule examples ready" : { tone: "info", title: "No feasible examples found" }),
        "Schedule examples could not be generated",
    ),

    "PUT /schedules/students/:id/standard-group": made("Student assigned to group", "Group assignment failed"),
    "PUT /students/:id/advisor": made("Advisor assigned", "Advisor assignment failed"),
    "POST /students/:id/advisor-handover/questions": made("Answer ready", "The question could not be answered"),
    "PUT /students/:id/semester-standing": made("Semester standing recorded", "Recording semester standing failed"),
    "PATCH /users/:id/account-status": made(
        ({ body }) => (body?.isActive ? "Account activated" : "Account deactivated"),
        ({ body }) => (body?.isActive ? "Account activation failed" : "Account deactivation failed"),
    ),
    "POST /advisors": made("Advisor added", "Adding the advisor failed"),
    "POST /advisors/remove": made("Advisor removed", "Removing the advisor failed"),
    "POST /messages": made("Message sent", "Sending the message failed"),
    "POST /messages/conversations": made("Conversation opened", "Opening the conversation failed"),
    "POST /messages/conversations/:id/messages": made("Message sent", "Sending the message failed"),
    "PUT /messages/blocks/:id": made("Person blocked", "Blocking failed"),
    "DELETE /messages/blocks/:id": made("Person unblocked", "Unblocking failed"),
    "POST /messages/reports": made("Message reported to staff", "Reporting the message failed"),
    "PATCH /messages/reports/:id": made(
        ({ body }) => (body?.status === "dismissed" ? "Report dismissed" : "Report marked as reviewed"),
        "Saving the review failed",
    ),

    "POST /overrides": made("Exception request sent", "Exception request not sent"),
    "PATCH /overrides/:id/withdraw": made("Exception request withdrawn", "Withdrawal failed"),
    "POST /overrides/slot-changes": made("Slot-change request submitted", "Slot-change request failed"),
    "PATCH /overrides/slot-changes/:id/withdraw": made("Slot-change request withdrawn", "Withdrawal failed"),
    "PUT /overrides/:id/resolve": decided("Request", "action"),
    "POST /swap-requests": made("Swap request submitted", "Swap request failed"),
    "PUT /swap-requests/:id/withdraw": made("Swap request withdrawn", "Withdrawal failed"),
    "POST /swap-requests/:id/complete": made("Swap completed", "Swap failed"),
    // Swap alerts (Sprint 3, Member 7).
    "POST /swap-requests/watches": made("Swap alert saved", "Saving the swap alert failed"),
    "PUT /swap-requests/watches/:id": made("Swap alert updated", "Updating the swap alert failed"),
    "PUT /swap-requests/watches/:id/cancel": made("Swap alert cancelled", "Cancelling the swap alert failed"),
    // Carpooling (Sprint 3, Member 2; screens by Member 8). docs/carpool-contract.md.
    "POST /carpool/rides": made("Ride offered", "Ride offer failed"),
    "PUT /carpool/rides/:id/cancel": made("Ride cancelled", "Cancelling the ride failed"),
    "POST /carpool/rides/:id/bookings": made("Seat requested", "Seat request failed"),
    "PUT /carpool/bookings/:id/decision": decided("Seat request", "action"),
    "PUT /carpool/bookings/:id/accept": made("Invitation accepted", "Accepting the invitation failed"),
    "PUT /carpool/bookings/:id/decline": made("Invitation declined", "Declining the invitation failed"),
    "PUT /carpool/bookings/:id/withdraw": made("Withdrawn", "Withdrawal failed"),
    "POST /carpool/requests": made("Ride request posted", "Ride request failed"),
    "PUT /carpool/requests/:id/cancel": made("Ride request cancelled", "Cancelling the ride request failed"),
    "POST /carpool/requests/:id/invitations": made("Invitation sent", "Invitation failed"),
    "POST /mandatory-removals": made("Removal request submitted", "Removal request failed"),
    "PUT /mandatory-removals/:id/decision": decided("Removal request", "action"),
    "PUT /preferences/me": saved("Preferences"),

    "POST /graduation-plans": made("Graduation plan created", "Graduation plan creation failed"),
    "PUT /graduation-plans/:id": saved("Graduation plan"),
    "DELETE /graduation-plans/:id": made("Graduation plan deleted", "Graduation plan deletion failed"),
    "POST /graduation-plans/:id/submit": made("Graduation plan submitted", "Submitting the graduation plan failed"),
    "POST /graduation-plans/:id/decision": made(
        ({ body }) => (body?.decision === "accepted" ? "Graduation plan accepted" : "Graduation plan returned for changes"),
        "Saving the decision failed",
    ),
    "POST /exit-exam-requests": made("Exit-exam request submitted", "Exit-exam request failed"),
    "POST /exit-exam-requests/:id/decision": decided("Exit-exam request"),

    // Leads straight to Google's page. The result is shown on the way back.
    "POST /calendar/google/authorize": made(null, "Google Calendar connection failed"),
    "POST /calendar/sync": made("Google Calendar synchronized", "Google Calendar synchronization failed"),
    "DELETE /calendar/connection": made("Google Calendar disconnected", "Disconnecting Google Calendar failed"),

    "PATCH /notifications/read-all": made("All notifications marked as read", "Marking notifications as read failed"),
    "PATCH /notifications/:id/read": made("Marked as read", "Marking as read failed"),
    "PATCH /notifications/:id/unread": made("Marked as unread", "Marking as unread failed"),
    "POST /messages/:id/reply": made("Reply sent", "Sending the reply failed"),
}).map(([key, rule]) => {
    const [method, path] = key.split(" ");
    const pattern = new RegExp(`^${path.split("/").map((part) => (part === ":id" ? "[^/]+" : part)).join("/")}$`);
    // Fixed addresses win over ones with an ID: /courses/import is not a course.
    return { method, pattern, ids: path.split(":id").length - 1, rule };
}).sort((a, b) => a.ids - b.ids);

const DOWNLOAD = made("File downloaded", "Download failed");
const GENERAL = {
    POST: made("Action completed", "Action failed"),
    PUT: made("Changes saved", "Saving changes failed"),
    PATCH: made("Changes saved", "Saving changes failed"),
    DELETE: made("Deleted", "Deletion failed"),
};

/** The rule for a request, or null when it only reads data. */
export function findFeedbackRule({ method = "get", url = "", responseType } = {}) {
    const verb = method.toUpperCase();
    if (!GENERAL[verb]) return verb === "GET" && responseType === "blob" ? DOWNLOAD : null;
    const path = url.split("?")[0];
    return RULES.find((item) => item.method === verb && item.pattern.test(path))?.rule ?? GENERAL[verb];
}

/* ---------- Called by axiosClient ---------- */

function report(part, context, fallback) {
    const { config } = context;
    if (!config || config.feedback === false) return;
    const answer = findFeedbackRule(config)?.[part];
    const result = typeof answer === "function" ? answer(context) : answer;
    if (!result) return;
    const shown = { ...fallback, ...(typeof result === "string" ? { title: result } : result) };
    // Pages no longer repeat results in banners, so a delivery warning travels with the popup.
    if (context.warning) shown.detail = [shown.detail, context.warning].filter(Boolean).join(" ");
    showFeedback(shown);
}

function notificationWarning(data) {
    const warning = data?.notificationWarning;
    if (!warning) return "";
    return typeof warning === "string" ? warning : "Some notifications could not be delivered.";
}

export function reportSuccess(response) {
    report("success", {
        config: response.config,
        data: response.data,
        body: response.config?.feedbackBody,
        warning: notificationWarning(response.data),
    }, { tone: "success" });
}

export function reportFailure(error) {
    const { config, response } = error;
    const detail = response
        ? response.data?.message ?? ""
        : "We could not reach the server.";
    report("failure", { config, response, body: config?.feedbackBody }, { tone: "error", detail });
}
