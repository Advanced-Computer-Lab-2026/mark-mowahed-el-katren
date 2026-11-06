import mongoose from "mongoose";
import ExtraHoursFinancialRecord, { FINANCIAL_RECORD_STATUSES } from "../models/ExtraHoursFinancialRecord.js";
import ExtraHoursInstallmentCharge from "../models/ExtraHoursInstallmentCharge.js";
import ExtraHoursRequest, { SETTLEMENT_OPTIONS } from "../models/ExtraHoursRequest.js";
import StudentSchedule from "../models/StudentSchedule.js";
import CourseOffering from "../models/CourseOffering.js";
import WalletTransaction from "../models/WalletTransaction.js";
import { Student } from "../models/User.js";
import { getAdvisingAllowance } from "./advisingAllowance.js";
import { draftOfferingIds } from "../utils/schedule.js";
import { extraHoursError, requireExtraHoursId } from "./extraHoursWorkflow.js";
import { readStudentPagination, serializeExtraHoursFinancialRecord } from "./extraHoursSettlement.js";

const same = (a, b) => String(a) === String(b);
function requireStaff(viewer) {
    if (!["coordinator", "administrator"].includes(viewer.permissionRole)) throw extraHoursError(403, "Only coordinators and administrators can manage financial records.");
}
const cairo = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" });
const localDay = (time) => {
    const parts = Object.fromEntries(cairo.formatToParts(new Date(time)).map(({ type, value }) => [type, value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
};

// Earliest instant on the named Cairo date, including the midnight DST gap.
export function cairoDayStart(day) {
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw extraHoursError(400, "Dates must use YYYY-MM-DD.");
    const utc = Date.parse(`${day}T00:00:00.000Z`);
    if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== day || Number(day.slice(0, 4)) < 1900 || Number(day.slice(0, 4)) > 9999) {
        throw extraHoursError(400, "Use a real calendar date between years 1900 and 9999.");
    }
    let low = utc - 36 * 3600000, high = utc + 36 * 3600000;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (localDay(middle) < day) low = middle + 1; else high = middle;
    }
    return new Date(low);
}

export function readFinancialQuery(query) {
    const { page, limit } = readStudentPagination(query);
    const scalar = (name) => {
        const value = query[name];
        if (value === undefined || value === "") return null;
        if (typeof value !== "string" || value.length > 100) throw extraHoursError(400, "A search or filter value is not valid. Clear the filters and try again.");
        return value.trim() || null;
    };
    const status = scalar("status"), settlementOption = scalar("settlementOption");
    if (status && !FINANCIAL_RECORD_STATUSES.includes(status)) throw extraHoursError(400, "Unknown financial status.");
    if (settlementOption && !SETTLEMENT_OPTIONS.includes(settlementOption)) throw extraHoursError(400, "Unknown settlement option.");
    const startDate = scalar("startDate"), endDate = scalar("endDate");
    const filter = {};
    if (status) filter.status = status;
    if (settlementOption) filter.settlementOption = settlementOption;
    if (startDate) filter.recordedAt = { $gte: cairoDayStart(startDate) };
    if (endDate) {
        cairoDayStart(endDate); // Validate before adding a calendar day.
        if (endDate === "9999-12-31") throw extraHoursError(400, "End date must be before 9999-12-31.");
        const next = new Date(Date.parse(`${endDate}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
        filter.recordedAt = { ...filter.recordedAt, $lt: cairoDayStart(next) };
    }
    if (startDate && endDate && startDate > endDate) throw extraHoursError(400, "Start date must be on or before end date.");
    return { filter, page, limit, studentId: scalar("studentId") };
}

export function serializeStaffFinancialRecord(record) {
    const student = record.student;
    return { ...serializeExtraHoursFinancialRecord(record), version: record.__v,
        student: student ? { id: student._id, fullName: student.fullName, studentId: student.studentId } : null,
        reversalAction: record.status === "paid" ? "refund" : record.status === "deferred" ? "cancel_deferred" : null };
}

export async function listFinancialRecords(viewer, query) {
    requireStaff(viewer);
    const { filter, page, limit, studentId } = readFinancialQuery(query);
    if (studentId) {
        const escaped = studentId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.student = { $in: (await Student.find({ studentId: new RegExp(escaped, "i") }).select("_id")).map((student) => student._id) };
    }
    const [records, total] = await Promise.all([
        ExtraHoursFinancialRecord.find(filter).populate("student", "fullName studentId").populate("academicTerm", "academicYear season")
            .sort({ recordedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
        ExtraHoursFinancialRecord.countDocuments(filter),
    ]);
    return { records: records.map(serializeStaffFinancialRecord), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }, dateTimeZone: "Africa/Cairo" };
}

function requireMatchingSettlement(record, request) {
    if (!request || !same(record.student, request.student) || !same(record.academicTerm, request.academicTerm)
        || record.amount !== request.totalCost || record.currency !== request.currency || record.settlementOption !== request.settlementOption
        || request.coordinatorDecision.decision !== "approved" || record.status !== request.status) {
        throw extraHoursError(409, "The request and financial record disagree. Reconcile settlement before reversal.");
    }
}

async function revokeUnprocessedAdditions(request, student, session) {
    const schedule = await StudentSchedule.findOne({ student: request.student, academicTerm: request.academicTerm }).session(session);
    if (!schedule || schedule.scheduleType !== "advising" || schedule.status !== "draft") {
        throw extraHoursError(409, "Reversal requires an advising draft. Return an unprocessed schedule to draft before cancelling; processed schedules require a separate academic reversal.");
    }
    const requested = new Set(request.requestedCourses.map((item) => String(item.offering)));
    const requestedCourses = new Set(request.requestedCourses.map((item) => String(item.course)));
    const offerings = await CourseOffering.find({ _id: { $in: schedule.entries.map((entry) => entry.offering) } }).select("course").session(session);
    const byId = new Map(offerings.map((offering) => [String(offering._id), offering]));
    const retained = [];
    for (const entry of schedule.entries) {
        const owned = same(entry.extraHoursRequest, request._id);
        const overlaps = requested.has(String(entry.offering)) || requestedCourses.has(String(byId.get(String(entry.offering))?.course));
        if (owned && !requested.has(String(entry.offering))) throw extraHoursError(409, "Schedule ownership does not match the request's offerings.");
        if (overlaps && !owned) throw extraHoursError(409, "A requested course has no matching activation ownership. Reconcile it before reversal.");
        if (!owned) retained.push(entry.toObject());
    }
    // The request's courses also leave the draft's chosen courses (selectedCourses), where
    // activation adds them. A request may only name courses not already in the draft (Req 83).
    const retainedSelected = (schedule.selectedCourses ?? []).filter((id) => !requested.has(String(id)));
    const remainingIds = draftOfferingIds({ selectedCourses: retainedSelected, entries: retained });
    // Drafts reserve no seats. Never decrement assignedCount without reservation provenance.
    const remainingOfferings = await CourseOffering.find({ _id: { $in: remainingIds } }).populate("course", "creditHours").session(session);
    const hours = new Map(remainingOfferings.map((offering) => [String(offering._id), offering.course?.creditHours]));
    let total = 0;
    for (const id of remainingIds) {
        const value = hours.get(id);
        if (!Number.isInteger(value) || value < 1) throw extraHoursError(409, "The remaining draft contains an invalid course. Reconcile it before reversal.");
        total += value;
    }
    const others = await ExtraHoursRequest.find({ student: request.student, academicTerm: request.academicTerm,
        _id: { $ne: request._id }, status: { $in: ["paid", "deferred"] } }).select("totalExtraHours").session(session);
    const allowance = getAdvisingAllowance(student).standardAllowance + others.reduce((sum, other) => sum + other.totalExtraHours, 0);
    if (total > allowance) throw extraHoursError(409, "The remaining draft would exceed its allowance. Adjust the draft before cancellation.");
    // Always write the schedule to conflict with concurrent edits/processing/settlement.
    const result = await StudentSchedule.updateOne({ _id: schedule._id, status: "draft", __v: schedule.__v },
        { $set: { entries: retained, selectedCourses: retainedSelected }, $inc: { __v: 1 } }, { session });
    if (result.modifiedCount !== 1) throw extraHoursError(409, "Schedule changed during reversal. Reload and retry.");
    return draftOfferingIds(schedule).length - remainingIds.length;
}

/** The staff command is the cancellation authorization; actor/reason are persisted
 * with all financial/academic effects. Never accept client amounts or destinations. */
export async function reverseFinancialRecord(viewer, id, body) {
    requireStaff(viewer); requireExtraHoursId(id, "financialRecordId");
    if (typeof body?.reason !== "string" || !body.reason.trim() || body.reason.trim().length > 500) throw extraHoursError(400, "A cancellation reason of 1 to 500 characters is required.");
    if (!Number.isSafeInteger(body.version) || body.version < 0) throw extraHoursError(400, "Reload the financial record and try again.");
    const session = await mongoose.startSession();
    let result;
    try {
        await session.withTransaction(async () => {
            const record = await ExtraHoursFinancialRecord.findById(id).session(session);
            if (!record) throw extraHoursError(404, "Financial record not found.");
            const request = await ExtraHoursRequest.findById(record.request).session(session);
            requireMatchingSettlement(record, request);
            if (["refunded", "cancelled"].includes(record.status)) {
                result = { recordId: record._id, requestId: request._id, replayed: true }; return;
            }
            if (record.__v !== body.version) throw extraHoursError(409, "Financial record changed. Reload it before reversing.");
            const paid = record.status === "paid";
            if (!paid && record.status !== "deferred") throw extraHoursError(409, "Only a paid or unpaid deferred charge may be reversed.");
            const student = await Student.findOne({ _id: record.student, studentType: "advising" }).session(session);
            if (!student) throw extraHoursError(409, "The financial record's advising student is missing.");
            const removedEntries = await revokeUnprocessedAdditions(request, student, session);
            const now = new Date(), next = paid ? "refunded" : "cancelled";
            if (record.settlementOption === "deferred_installment") {
                const charge = await ExtraHoursInstallmentCharge.findOne({ financialRecord: record._id }).session(session);
                if (!charge || !same(charge.request, request._id) || !same(charge.student, record.student) || !same(charge.academicTerm, record.academicTerm)
                    || !same(charge.installmentId, record.installmentId) || charge.reference !== record.deferredChargeReference
                    || charge.amount !== record.amount || charge.currency !== record.currency || charge.status !== (paid ? "paid" : "outstanding")) {
                    throw extraHoursError(409, "The linked installment charge is missing or disagrees with settlement. Reconcile it before reversal.");
                }
                if (!paid) {
                    charge.status = "cancelled"; charge.cancelledAt = now; charge.cancelledBy = viewer._id; charge.cancellationReason = body.reason.trim();
                    await charge.save({ session });
                }
            }
            if (paid) {
                const oldCents = Math.round(student.walletBalance * 100), refundCents = Math.round(record.amount * 100);
                if (!Number.isSafeInteger(oldCents) || !Number.isSafeInteger(refundCents) || oldCents < 0 || !Number.isSafeInteger(oldCents + refundCents)
                    || Math.abs(student.walletBalance * 100 - oldCents) > 0.000001) throw extraHoursError(409, "The wallet balance cannot be safely credited.");
                const balanceAfter = (oldCents + refundCents) / 100;
                const update = await Student.updateOne({ _id: student._id, walletBalance: student.walletBalance }, { $set: { walletBalance: balanceAfter } }, { session });
                if (update.modifiedCount !== 1) throw extraHoursError(409, "Wallet changed. Reload and retry.");
                const [walletEntry] = await WalletTransaction.create([{ student: student._id, type: "refund_credit", amount: record.amount,
                    currency: record.currency, transactionAt: now, relatedEntityType: "request", relatedEntityId: request._id, balanceAfter }], { session });
                record.refundWalletTransaction = walletEntry._id;
            }
            record.status = next; record.reversedAt = now; record.reversedBy = viewer._id; record.reversalReason = body.reason.trim();
            request.status = next;
            request.history.push({ action: next, actor: viewer._id, fromStatus: paid ? "paid" : "deferred", toStatus: next,
                at: now, note: body.reason.trim(), reference: String(record._id) });
            await record.save({ session }); await request.save({ session });
            result = { recordId: record._id, requestId: request._id, replayed: false, removedEntries };
        }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
        return result;
    } catch (error) {
        if (error.code === 20 || error.codeName === "IllegalOperation" || /Transaction numbers are only allowed|transactions are not supported/i.test(error.message)) {
            throw extraHoursError(503, "Refunds and cancellations are temporarily unavailable. No money, charges or course selections were changed. Contact the system administrator to enable financial processing.");
        }
        if (["VersionError", "DocumentNotFoundError"].includes(error.name)) throw extraHoursError(409, "Settlement changed during reversal. Reload and retry.");
        throw error;
    } finally { await session.endSession(); }
}

/** Unsaved charge factory for Member 8's transaction; no fake installment IDs. */
export function buildExtraHoursInstallmentCharge(record) {
    if (record.status !== "deferred" || record.settlementOption !== "deferred_installment" || !record.installmentId || !record.deferredChargeReference) throw extraHoursError(409, "A genuine deferred settlement record is required.");
    return new ExtraHoursInstallmentCharge({ financialRecord: record._id, request: record.request, student: record.student,
        academicTerm: record.academicTerm, installmentId: record.installmentId, reference: record.deferredChargeReference,
        amount: record.amount, currency: record.currency });
}
