/** The request ID people see and search by (Reqs 98, 99), for example EH-9F3A01C2. */
export function requestReference(id) {
    return `EH-${String(id).slice(-8).toUpperCase()}`;
}

/** Req 95's settlement statuses, as a coordinator filters them (Req 86). */
export const SETTLEMENT_STATUSES = [
    "awaiting_payment_choice", "awaiting_payment", "payment_failed", "awaiting_deferred_confirmation",
    "paid", "deferred", "cancelled", "refunded",
];

/**
 * Null until a coordinator approves. A failed gateway try is derived from the latest try rather
 * than stored, so everything that treats the request as awaiting payment still does (Req 93).
 */
export function settlementStatus(request) {
    if (["pending", "rejected", "withdrawn"].includes(request.status)) return null;
    if (request.status === "awaiting_payment" && request.paymentAttempts?.at(-1)?.status === "failed") return "payment_failed";
    return request.status;
}

/** The same rule as a database filter. */
export function settlementStatusFilter(status) {
    const latestTry = { $arrayElemAt: [{ $ifNull: ["$paymentAttempts.status", []] }, -1] };
    if (status === "payment_failed") return { status: "awaiting_payment", $expr: { $eq: [latestTry, "failed"] } };
    if (status === "awaiting_payment") return { status, $expr: { $ne: [latestTry, "failed"] } };
    return { status };
}
