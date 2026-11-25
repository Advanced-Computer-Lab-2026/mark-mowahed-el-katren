import ExtraHoursRequest, { SETTLEMENT_OPTIONS } from "../models/ExtraHoursRequest.js";
import ExtraHoursFinancialRecord from "../models/ExtraHoursFinancialRecord.js";
import { extraHoursError, requireExtraHoursId } from "./extraHoursWorkflow.js";
import { requestReference } from "../utils/extraHoursStatus.js";

const CHOICE_NEXT_STATE = { pay_now: "awaiting_payment", deferred_installment: "awaiting_deferred_confirmation" };

function isConfirmedChoice(request, choice) {
    return request.coordinatorDecision.decision === "approved" && request.settlementOption === choice
        && (request.status === CHOICE_NEXT_STATE[choice] || request.status === "paid"
            || choice === "deferred_installment" && request.status === "deferred");
}

export async function chooseExtraHoursSettlement(viewer, id, body) {
    if (viewer.permissionRole !== "advising_student") throw extraHoursError(403, "Only an advising student can choose their settlement option.");
    requireExtraHoursId(id, "requestId");
    if (!SETTLEMENT_OPTIONS.includes(body?.choice)) throw extraHoursError(400, "Choose Pay Now or the next university installment.");
    if (body.version !== undefined && (!Number.isSafeInteger(body.version) || body.version < 0)) {
        throw extraHoursError(400, "Reload the request and try again.");
    }
    const filter = { _id: id, student: viewer._id };
    const request = await ExtraHoursRequest.findOne(filter);
    if (!request) throw extraHoursError(404, "Extra-hours request not found.");
    // A lost response can be retried safely, including with its old client version.
    if (isConfirmedChoice(request, body.choice)) return { request, replayed: true };
    if (request.status !== "awaiting_payment_choice" || request.coordinatorDecision.decision !== "approved"
        || request.settlementOption !== null || (body.version !== undefined && body.version !== request.__v)) {
        throw extraHoursError(409, "The request has changed or its settlement option is already confirmed. Reload it before continuing.");
    }
    request.settlementOption = body.choice;
    request.settlementSelectedAt = new Date();
    request.status = CHOICE_NEXT_STATE[body.choice];
    request.history.push({ action: "settlement_choice", actor: viewer._id, fromStatus: "awaiting_payment_choice",
        toStatus: request.status, reference: body.choice,
        note: body.choice === "pay_now" ? "Student confirmed Pay Now. Payment is still required."
            : "Student selected the next university installment. Installment confirmation is still required." });
    try { await request.save(); }
    catch (error) {
        if (error.name !== "VersionError") throw error;
        const current = await ExtraHoursRequest.findOne(filter);
        if (current && isConfirmedChoice(current, body.choice)) return { request: current, replayed: true };
        throw extraHoursError(409, "Another action confirmed this request first. Reload it to see the current option.");
    }
    return { request, replayed: false };
}

/**
 * Server-only handoff for Members 8/9, NOT an HTTP payment endpoint.
 * Constructs a record from the approved request's immutable amount/ownership.
 * The caller must verify real payment/deferral and save this record together
 * with the request, installment/wallet and activation in ONE transaction.
 * This function performs no writes, charges or schedule activation.
 */
export function buildExtraHoursFinancialRecord({ request, paymentMethod, transactionReference,
    deferredChargeReference, installment, confirmedAt = new Date() }) {
    if (request.coordinatorDecision.decision !== "approved"
        || request.status !== CHOICE_NEXT_STATE[request.settlementOption]) {
        throw extraHoursError(409, "An approved request with its confirmed settlement choice is required.");
    }
    const deferred = request.settlementOption === "deferred_installment";
    return new ExtraHoursFinancialRecord({
        student: request.student, request: request._id, academicTerm: request.academicTerm,
        amount: request.totalCost, currency: request.currency, settlementOption: request.settlementOption,
        status: deferred ? "deferred" : "paid", recordedAt: confirmedAt,
        paymentMethod: deferred ? "installment_ledger" : paymentMethod,
        transactionReference: deferred ? null : transactionReference,
        paidAt: deferred ? null : confirmedAt, deferredAt: deferred ? confirmedAt : null,
        deferredChargeReference: deferred ? deferredChargeReference : null,
        installmentId: deferred ? installment?.id : null,
        installmentReference: deferred ? installment?.reference : null,
        installmentDueDate: deferred ? installment?.dueDate : null,
    });
}

export function serializeExtraHoursFinancialRecord(record) {
    const term = record.academicTerm;
    const requestId = record.request?._id ?? record.request;
    return {
        id: record._id, requestId, requestReference: requestReference(requestId),
        academicTerm: term ? { id: term._id, academicYear: term.academicYear, season: term.season } : null,
        amount: record.amount, currency: record.currency, settlementOption: record.settlementOption,
        status: record.status, paymentMethod: record.paymentMethod,
        transactionReference: record.transactionReference, deferredChargeReference: record.deferredChargeReference,
        installment: record.installmentId ? { id: record.installmentId, reference: record.installmentReference, dueDate: record.installmentDueDate } : null,
        recordedAt: record.recordedAt, paidAt: record.paidAt, deferredAt: record.deferredAt,
        reversal: record.reversedAt ? { at: record.reversedAt, reason: record.reversalReason,
            refundWalletTransaction: record.refundWalletTransaction } : null,
    };
}

export function readStudentPagination(query) {
    const read = (name, fallback, max) => {
        if (query[name] === undefined) return fallback;
        if (typeof query[name] !== "string" || !/^\d+$/.test(query[name])
            || !Number.isSafeInteger(Number(query[name])) || Number(query[name]) < 1 || Number(query[name]) > max) {
            throw extraHoursError(400, `The ${name === "page" ? "page number" : "page size"} must be a whole number from 1 to ${max}.`);
        }
        return Number(query[name]);
    };
    return { page: read("page", 1, 100000), limit: read("limit", 25, 100) };
}
