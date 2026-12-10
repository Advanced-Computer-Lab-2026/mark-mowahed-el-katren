// Carpooling (Sprint 3, Member 8): helpers shared by the student carpool screens.
// Backend and the shape of a ride, booking and post: docs/carpool-contract.md.

export const DIRECTION_LABELS = { to_campus: "To campus", from_campus: "From campus" };

// The message to show when a request fails: the server's own sentence, or a reason it didn't arrive.
export function requestError(error, fallback = "Something went wrong.") {
    if (error?.response) return error.response.data?.message || fallback;
    return "We could not reach the server.";
}

/** "Sunday 20 Dec 2026" for a ride's YYYY-MM-DD date. */
export function formatRideDate(date) {
    const parsed = new Date(`${date}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric" });
}

/** "to campus from Al Rehab" / "from campus to Al Rehab", for one line describing a journey. */
export function journeyPhrase({ direction, pickupPoint }) {
    const place = pickupPoint?.label ?? "";
    const preposition = direction === "to_campus" ? "from" : "to";
    return `${DIRECTION_LABELS[direction]?.toLowerCase() ?? direction}${place ? ` ${preposition} ${place}` : ""}`;
}

// How a fit status shows as a badge. "" is a neutral badge (no color), for cases we can't score.
const FIT_BADGE = {
    fits: ["badge-success", "Fits your classes"],
    arrives_late: ["badge-warning", "Arrives after class"],
    leaves_early: ["badge-warning", "Leaves before class ends"],
    no_class: ["", "No class that day"],
    no_schedule: ["", "No schedule to match"],
    outside_term: ["", "Outside the term"],
};

export function fitBadge(fit) {
    const [badge, label] = FIT_BADGE[fit?.status] ?? ["", "Not matched"];
    return { badge, label };
}

// Today as YYYY-MM-DD, for a date input's default and minimum. Local date, which is Cairo in use.
export function todayDate() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

// What a booking's status means to the passenger, for the "My journeys" list.
export const BOOKING_STATUS = {
    pending: { label: "Waiting for the driver", badge: "badge-warning" },
    invited: { label: "Driver invited you", badge: "badge-warning" },
    approved: { label: "Seat confirmed", badge: "badge-success" },
    rejected: { label: "Declined by the driver", badge: "badge-danger" },
    declined: { label: "You declined", badge: "" },
    withdrawn: { label: "Withdrawn", badge: "" },
    cancelled: { label: "Ride cancelled", badge: "badge-danger" },
};

export const REQUEST_STATUS = {
    open: { label: "Waiting for a driver", badge: "badge-warning" },
    matched: { label: "Seat found", badge: "badge-success" },
    cancelled: { label: "Cancelled", badge: "" },
};
