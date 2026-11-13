import SwapRequest from "../models/SwapRequest.js";

/**
 * A normal student's whole-schedule swap requests, for deriving their workflow status
 * (Reqs 6, 122). Mirrors getExtraHoursByStudent in extraHoursWorkflowLookup.js.
 *
 * Every status is loaded, not just `open`, because the status a student shows falls back to
 * their most recent final request. The term is populated because "expired" is derived from
 * its swapDeadline through effectiveSwapStatus, never stored.
 *
 * @param {Array} studentIds
 * @returns {Promise<Map<string, Array>>} requester id -> requests, newest first
 */
export async function getSwapRequestsByStudent(studentIds) {
    const grouped = new Map();
    if (!studentIds.length) return grouped;

    const requests = await SwapRequest.find({ requester: { $in: studentIds } })
        .select("requester academicTerm status createdAt updatedAt completedAt completedIntoGroup withdrawnAt withdrawnReason")
        .populate("academicTerm", "season academicYear swapDeadline")
        .sort({ createdAt: -1, _id: -1 })
        .lean();

    for (const request of requests) {
        const key = String(request.requester);
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(request);
    }
    return grouped;
}
