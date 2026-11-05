import ExtraHoursRequest from "../models/ExtraHoursRequest.js";

export async function getExtraHoursByStudent(studentIds) {
    const grouped = new Map();
    if (!studentIds.length) return grouped;
    const requests = await ExtraHoursRequest.find({ student: { $in: studentIds }, status: { $in: [
        "pending", "awaiting_payment_choice", "awaiting_payment", "awaiting_deferred_confirmation", "paid", "deferred",
    ] } }).select("student academicTerm status updatedAt").sort({ updatedAt: -1, _id: -1 }).lean();
    for (const request of requests) {
        const key = String(request.student);
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(request);
    }
    return grouped;
}
