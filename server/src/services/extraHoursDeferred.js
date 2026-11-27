import mongoose from "mongoose";
import ExtraHoursFinancialRecord from "../models/ExtraHoursFinancialRecord.js";
import ExtraHoursInstallmentCharge from "../models/ExtraHoursInstallmentCharge.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import Installment from "../models/Installment.js";
import { isTransactionUnavailable, buildExtraHoursInstallmentCharge } from "./extraHoursFinancials.js";
import { activateCourses, checkStillApplies, paymentBlockedReason } from "./extraHoursPayments.js";
import { buildExtraHoursFinancialRecord } from "./extraHoursSettlement.js";
import { extraHoursError, requireExtraHoursId } from "./extraHoursWorkflow.js";

/**
 * Adding an approved extra-hours amount to the student's next university installment (Req 92).
 * confirmDeferredInstallment is the only writer of a deferred charge: the financial record, the
 * outstanding installment charge, the draft courses and the request status are saved in one
 * transaction or not at all. Nothing here touches the wallet, a gateway or paymentAttempts.
 * The contract is in docs/extra-hours-contract.md under "Installment confirmation (Member 8)".
 */

const CHANGED = "This request changed while saving. Reload it and try again.";

function money(amount) {
    return `EGP ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** The student's next installment: the earliest open one for the term that is not yet past due. */
export function findNextOpenInstallment(studentId, academicTermId, { session = null, now = new Date() } = {}) {
    return Installment.findOne({ student: studentId, academicTerm: academicTermId, status: "open", dueDate: { $gte: now } })
        .sort({ dueDate: 1, sequence: 1 }).session(session);
}

function describeInstallment(installment) {
    return installment ? { id: installment._id, reference: installment.reference, dueDate: installment.dueDate } : null;
}

function assertConfirmable(request) {
    if (request.status === "awaiting_deferred_confirmation" && request.settlementOption === "deferred_installment"
        && request.coordinatorDecision.decision === "approved") return;
    throw extraHoursError(409, {
        pending: "A coordinator has not approved this request yet.",
        awaiting_payment_choice: "Choose the next university installment before confirming it.",
        awaiting_payment: "You chose Pay Now for this request, so it can't be added to an installment.",
        paid: "This request was paid now, so it can't be added to an installment.",
        refunded: "This request was paid and refunded, so it can't be added to an installment.",
        cancelled: "This installment charge was cancelled.",
    }[request.status] ?? "This request can't be added to an installment.");
}

/** What the owning student sees before confirming: the installment it will join, or why it can't. */
export async function describeDeferredConfirmation(request) {
    if (request.status !== "awaiting_deferred_confirmation") return null;
    const installment = await findNextOpenInstallment(request.student?._id ?? request.student, request.academicTerm?._id ?? request.academicTerm);
    let blockedReason = null;
    if (!installment) {
        blockedReason = "You have no open university installment for this term, so the charge can't be added yet. Contact the registrar's office.";
    } else blockedReason = await paymentBlockedReason(request);
    return { canConfirm: !blockedReason, installment: describeInstallment(installment), blockedReason };
}

export async function confirmDeferredInstallment(viewer, id, body) {
    if (viewer.permissionRole !== "advising_student") throw extraHoursError(403, "Only an advising student can confirm an installment charge.");
    requireExtraHoursId(id, "requestId");
    const version = body?.version;
    if (version !== undefined && (!Number.isSafeInteger(version) || version < 0)) throw extraHoursError(400, "Reload the request and try again.");
    // Unique indexes must exist before concurrent confirmations rely on them.
    await Promise.all([ExtraHoursFinancialRecord.init(), ExtraHoursInstallmentCharge.init()]);
    const session = await mongoose.startSession();
    let result;
    try {
        await session.withTransaction(async () => {
            const request = await ExtraHoursRequest.findOne({ _id: id, student: viewer._id }).session(session);
            if (!request) throw extraHoursError(404, "Extra-hours request not found.");
            // A lost response can be retried safely, even with the old version.
            if (request.status === "deferred" && request.settlementOption === "deferred_installment") {
                result = { request, replayed: true };
                return;
            }
            assertConfirmable(request);
            if (version !== undefined && version !== request.__v) throw extraHoursError(409, "This request has changed. Reload it before continuing.");
            await checkStillApplies(request, session);
            const installment = await findNextOpenInstallment(viewer._id, request.academicTerm, { session });
            if (!installment) {
                throw extraHoursError(409, "You have no open university installment for this term, so the charge can't be added. Nothing was changed.");
            }
            const now = new Date();
            const record = buildExtraHoursFinancialRecord({
                request, confirmedAt: now, deferredChargeReference: `DEF-${request._id}`,
                installment: { id: installment._id, reference: installment.reference, dueDate: installment.dueDate },
            });
            await record.save({ session });
            await buildExtraHoursInstallmentCharge(record).save({ session });
            await activateCourses(request, session);
            request.status = "deferred";
            request.history.push({ action: "deferred", actor: viewer._id, fromStatus: "awaiting_deferred_confirmation", toStatus: "deferred",
                at: now, reference: record.deferredChargeReference,
                note: `${money(request.totalCost)} added to ${installment.reference}. Nothing was charged now. The approved hours and courses are active.` });
            await request.save({ session });
            result = { request, replayed: false, installment: describeInstallment(installment) };
        }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
        return result;
    } catch (error) {
        if (isTransactionUnavailable(error)) {
            throw extraHoursError(503, "Installment charges are temporarily unavailable. No hours, courses or charges were changed. Contact the system administrator to enable financial processing.");
        }
        if (["VersionError", "DocumentNotFoundError"].includes(error.name) || error.code === 11000) throw extraHoursError(409, CHANGED);
        throw error;
    } finally { await session.endSession(); }
}
