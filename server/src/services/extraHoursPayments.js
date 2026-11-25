import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import ExtraHoursFinancialRecord from "../models/ExtraHoursFinancialRecord.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import StudentSchedule from "../models/StudentSchedule.js";
import WalletTransaction from "../models/WalletTransaction.js";
import { Student } from "../models/User.js";
import { calculateExtraHoursEligibilityAndPricing } from "./extraHoursEligibility.js";
import { isTransactionUnavailable } from "./extraHoursFinancials.js";
import { buildExtraHoursFinancialRecord } from "./extraHoursSettlement.js";
import { extraHoursError, requireExtraHoursId } from "./extraHoursWorkflow.js";
import { activeGatewayProvider, gatewayFor, submitSandboxOutcome } from "./paymentGateway.js";

/**
 * Paying an approved extra-hours amount now (Reqs 91, 93). The amount always comes from the
 * approved request. settlePayment is the only writer of a payment: the financial record, wallet
 * debit, request status and draft courses are saved in one transaction or not at all.
 * The contract is in docs/extra-hours-contract.md under "Payment (Member 9)".
 */

const REQUEST_NOT_FOUND = "Extra-hours request not found.";
const CHANGED = "This request changed while saving. Reload it and try again.";

function money(amount) {
    return `EGP ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function findOwnRequest(viewer, id, session = null) {
    requireExtraHoursId(id, "requestId");
    const request = await ExtraHoursRequest.findOne({ _id: id, student: viewer._id }).session(session);
    if (!request) throw extraHoursError(404, REQUEST_NOT_FOUND);
    return request;
}

function requireStudent(viewer) {
    if (viewer.permissionRole !== "advising_student") throw extraHoursError(403, "Only an advising student can pay for their extra hours.");
}

function assertPayable(request) {
    if (request.status === "awaiting_payment" && request.settlementOption === "pay_now" && request.coordinatorDecision.decision === "approved") return;
    throw extraHoursError(409, {
        pending: "A coordinator has not approved this request yet, so it can't be paid.",
        awaiting_payment_choice: "Choose Pay Now before paying for this request.",
        awaiting_deferred_confirmation: "This request was added to your next university installment, so it can't be paid here.",
        deferred: "This request was added to your next university installment, so it can't be paid here.",
        paid: "This request is already paid.",
        refunded: "This request was paid and refunded, so it can't be paid again.",
    }[request.status] ?? "This request can't be paid.");
}

export function openAttempt(request) {
    return request.paymentAttempts.find((attempt) => attempt.status === "pending") ?? null;
}

// The approved courses must still fit the student's draft. The approved price stands; only
// eligibility, hours and the draft are checked again.
async function checkStillApplies(request, session = null) {
    try {
        await calculateExtraHoursEligibilityAndPricing({
            studentId: request.student?._id ?? request.student, academicTermId: request.academicTerm?._id ?? request.academicTerm,
            excludeRequestId: request._id, session,
            requestedItems: request.requestedCourses.map((item) => ({ offeringId: item.offering, requestedExtraHours: item.requestedExtraHours })),
        });
    } catch (error) {
        if (!error.statusCode) throw error;
        throw extraHoursError(409, `The approved hours can't be added to your schedule right now: ${error.message} Ask your advisor for help before paying.`);
    }
}

/** Why the approved hours can't be applied right now, or null. Shown before the student pays. */
export async function paymentBlockedReason(request) {
    try {
        await checkStillApplies(request);
        return null;
    } catch (error) {
        if (!error.statusCode) throw error;
        return error.message;
    }
}

const toCents = (amount) => Math.round(amount * 100);

async function debitWallet({ viewer, request, at, session }) {
    const student = await Student.findById(viewer._id).session(session);
    const balance = toCents(student.walletBalance ?? 0), amount = toCents(request.totalCost);
    if (balance < amount) {
        throw extraHoursError(409, `Your wallet balance of ${money(balance / 100)} does not cover ${money(request.totalCost)}. Use the payment gateway instead.`);
    }
    const balanceAfter = (balance - amount) / 100;
    const updated = await Student.updateOne({ _id: student._id, walletBalance: student.walletBalance }, { $set: { walletBalance: balanceAfter } }, { session });
    if (updated.modifiedCount !== 1) throw extraHoursError(409, "Your wallet changed while paying. Reload and try again.");
    await WalletTransaction.create([{ student: student._id, type: "payment_debit", amount: request.totalCost, currency: request.currency,
        transactionAt: at, relatedEntityType: "request", relatedEntityId: request._id, balanceAfter }], { session });
}

// Adds the paid courses to the draft (Req 91). Sessions and seats come later, from Req 76.
async function activateCourses(request, session) {
    const schedule = await StudentSchedule.findOne({ student: request.student, academicTerm: request.academicTerm, scheduleType: "advising", status: "draft" }).session(session);
    const updated = schedule && await StudentSchedule.updateOne({ _id: schedule._id, status: "draft", __v: schedule.__v },
        { $addToSet: { selectedCourses: { $each: request.requestedCourses.map((item) => item.offering) } }, $inc: { __v: 1 } }, { session });
    if (updated?.modifiedCount !== 1) throw extraHoursError(409, "The schedule changed while paying. Reload and try again.");
}

/**
 * Throws with `notApplied` when the payment can never be applied, so the caller returns a gateway
 * payment. Any other failure leaves the gateway payment to be checked again.
 */
async function settlePayment({ viewer, requestId, method, transactionReference, attemptId = null }) {
    // Unique indexes must exist before a concurrent payment relies on them.
    await Promise.all([ExtraHoursFinancialRecord.init(), WalletTransaction.init()]);
    const session = await mongoose.startSession();
    let result;
    try {
        await session.withTransaction(async () => {
            const request = await findOwnRequest(viewer, requestId, session);
            const attempt = attemptId && request.paymentAttempts.id(attemptId);
            // A repeated confirmation finds its own payment already saved.
            if (attempt?.status === "succeeded" || (!attemptId && request.status === "paid")) {
                result = { request, replayed: true };
                return;
            }
            try {
                assertPayable(request);
                if (!attempt && openAttempt(request)) {
                    throw extraHoursError(409, "A gateway payment is still open. Finish or cancel it before paying from your wallet.");
                }
                await checkStillApplies(request, session);
            } catch (error) {
                if (error.statusCode) error.notApplied = true;
                throw error;
            }
            const now = new Date();
            if (method === "wallet") await debitWallet({ viewer, request, at: now, session });
            const record = buildExtraHoursFinancialRecord({ request, paymentMethod: method, transactionReference, confirmedAt: now });
            await record.save({ session });
            await activateCourses(request, session);
            if (attempt) attempt.set({ status: "succeeded", finishedAt: now, transactionReference });
            request.status = "paid";
            request.history.push({ action: "paid", actor: viewer._id, fromStatus: "awaiting_payment", toStatus: "paid", at: now, reference: transactionReference,
                note: `${money(request.totalCost)} paid from ${method === "wallet" ? "the student's wallet" : "the payment gateway"}. The approved hours and courses are active.` });
            await request.save({ session });
            result = { request, replayed: false };
        }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
        return result;
    } catch (error) {
        if (isTransactionUnavailable(error)) {
            throw extraHoursError(503, "Payments are temporarily unavailable. No hours or courses were changed. Contact the system administrator to enable financial processing.");
        }
        if (["VersionError", "DocumentNotFoundError"].includes(error.name)) throw extraHoursError(409, CHANGED);
        throw error;
    } finally { await session.endSession(); }
}

function assertVersion(request, version) {
    if (version === undefined) return;
    if (!Number.isSafeInteger(version) || version < 0) throw extraHoursError(400, "Reload the request and try again.");
    if (version !== request.__v) throw extraHoursError(409, "This request has changed. Reload it before continuing.");
}

/** Req 91: pay the whole amount from the wallet. */
export async function payFromWallet(viewer, id, body) {
    requireStudent(viewer);
    const request = await findOwnRequest(viewer, id);
    if (request.status === "paid") return { request, replayed: true };
    assertPayable(request);
    assertVersion(request, body?.version);
    return settlePayment({ viewer, requestId: id, method: "wallet", transactionReference: `WAL-${randomBytes(8).toString("hex").toUpperCase()}` });
}

/** Opens the attempt's checkout, or returns the one already open after a lost response. */
async function ensureCheckout(request, attempt) {
    if (attempt.gatewayReference) return;
    const checkout = await gatewayFor(attempt).createCheckout({ attempt, requestId: request._id });
    attempt.set(checkout);
    try {
        await request.save();
    } catch (error) {
        if (error.name !== "VersionError") throw error;
    }
}

/** Reqs 91, 93: start a gateway payment. After a failed or cancelled one, this is the retry. */
export async function startGatewayPayment(viewer, id, body) {
    requireStudent(viewer);
    let request = await findOwnRequest(viewer, id);
    assertPayable(request);
    let attempt = openAttempt(request);
    if (attempt) {
        // It may have been finished at the gateway without coming back here.
        if (attempt.gatewayReference) {
            const synced = await syncGatewayPayment(viewer, id, String(attempt._id));
            if (synced.attempt.status !== "pending") return synced;
            return { ...synced, resumed: true };
        }
        await ensureCheckout(request, attempt);
        // Another tab may have opened the checkout first, so the saved one is returned.
        const saved = await findOwnRequest(viewer, id);
        return { request: saved, attempt: saved.paymentAttempts.id(attempt._id), resumed: true };
    }
    assertVersion(request, body?.version);
    const blocked = await paymentBlockedReason(request);
    if (blocked) throw extraHoursError(409, blocked);

    request.paymentAttempts.push({ provider: activeGatewayProvider(), amount: request.totalCost, currency: request.currency });
    try {
        await request.save();
    } catch (error) {
        if (error.name !== "VersionError") throw error;
        // Another tab started first: use its checkout rather than opening a second one.
        request = await findOwnRequest(viewer, id);
        if (!openAttempt(request)) throw extraHoursError(409, CHANGED);
    }
    attempt = openAttempt(request);
    try {
        await ensureCheckout(request, attempt);
    } catch (error) {
        await closeAttempt(viewer, id, attempt._id, "failed", "The payment gateway could not be reached. Nothing was charged.");
        throw error;
    }
    const current = await findOwnRequest(viewer, id);
    return { request: current, attempt: current.paymentAttempts.id(attempt._id), resumed: false };
}

async function closeAttempt(viewer, id, attemptId, status, reason) {
    for (let tries = 0; tries < 5; tries += 1) {
        const request = await findOwnRequest(viewer, id);
        const attempt = request.paymentAttempts.id(attemptId);
        if (attempt.status !== "pending") return { request, attempt, changed: false };
        attempt.set({ status, finishedAt: new Date(), failureReason: reason });
        request.history.push({ action: status === "failed" ? "payment_failed" : "payment_cancelled", actor: viewer._id,
            fromStatus: request.status, toStatus: request.status, note: `${reason} No hours or courses were applied.`, reference: attempt.gatewayReference });
        try {
            await request.save();
            return { request, attempt, changed: true };
        } catch (error) {
            if (error.name !== "VersionError") throw error;
        }
    }
    throw extraHoursError(409, CHANGED);
}

async function findAttempt(viewer, id, attemptId) {
    requireStudent(viewer);
    const request = await findOwnRequest(viewer, id);
    const attempt = mongoose.isValidObjectId(attemptId) ? request.paymentAttempts.id(attemptId) : null;
    if (!attempt) throw extraHoursError(404, "Payment not found.");
    return { request, attempt };
}

export async function getGatewayPayment(viewer, id, attemptId) {
    return findAttempt(viewer, id, attemptId);
}

/** Asks the gateway what happened to a payment and saves the result once. Safe to repeat. */
export async function syncGatewayPayment(viewer, id, attemptId) {
    const { request, attempt } = await findAttempt(viewer, id, attemptId);
    if (attempt.status !== "pending" || !attempt.gatewayReference) return { request, attempt, changed: false };
    const gateway = gatewayFor(attempt);
    const payment = await gateway.fetchPayment(attempt);
    if (payment.state === "pending") return { request, attempt, changed: false };
    if (payment.state !== "succeeded") return closeAttempt(viewer, id, attempt._id, payment.state, payment.reason);

    let refusal = null;
    if (payment.amount !== attempt.amount || payment.currency !== attempt.currency || !payment.transactionReference) {
        console.error("[payments] gateway result does not match the attempt", String(attempt._id));
        refusal = "The gateway reported a different amount.";
    } else {
        try {
            const settled = await settlePayment({ viewer, requestId: id, method: "gateway", transactionReference: payment.transactionReference, attemptId: attempt._id });
            return { request: settled.request, attempt: settled.request.paymentAttempts.id(attempt._id), changed: !settled.replayed };
        } catch (error) {
            if (!error.notApplied) throw error;
            refusal = error.message;
        }
    }
    // The money can't be applied, so it goes back through the gateway before the try is closed.
    await gateway.refund(attempt, payment.transactionReference);
    return closeAttempt(viewer, id, attempt._id, "failed", `The payment was returned because it could not be applied: ${refusal}`.slice(0, 500));
}

/** The student abandons an open checkout. If it was already paid, the payment is applied instead. */
export async function cancelGatewayPayment(viewer, id, attemptId) {
    const { request, attempt } = await findAttempt(viewer, id, attemptId);
    if (attempt.status !== "pending") return { request, attempt, changed: false };
    if (!attempt.gatewayReference) return closeAttempt(viewer, id, attempt._id, "cancelled", "The gateway payment was cancelled.");
    await gatewayFor(attempt).cancelCheckout(attempt);
    return syncGatewayPayment(viewer, id, attemptId);
}

/** The sandbox checkout page's choice, then the normal check with the gateway. */
export async function submitSandboxPayment(viewer, id, attemptId, body) {
    if (!["approve", "decline"].includes(body?.outcome)) throw extraHoursError(400, "Choose approve or decline.");
    const { attempt } = await findAttempt(viewer, id, attemptId);
    if (attempt.provider !== "sandbox") throw extraHoursError(409, "This payment is completed on the payment gateway's own page.");
    await submitSandboxOutcome(attempt, body.outcome);
    return syncGatewayPayment(viewer, id, attemptId);
}

export function serializePaymentAttempt(attempt, requestId) {
    return {
        id: attempt._id, provider: attempt.provider, status: attempt.status, amount: attempt.amount, currency: attempt.currency,
        gatewayReference: attempt.gatewayReference, transactionReference: attempt.transactionReference,
        startedAt: attempt.startedAt, finishedAt: attempt.finishedAt, failureReason: attempt.failureReason,
        // Where to finish an open payment: the gateway's page, or the sandbox page in this application.
        checkoutUrl: attempt.status === "pending" ? attempt.checkoutUrl : null,
        checkoutPath: `/student/extra-hours/${requestId}/payment/${attempt._id}`,
    };
}

/** What the paying student can do on their request (Reqs 91, 93). */
export async function serializeOwnPayment(request, viewer) {
    const payable = request.status === "awaiting_payment";
    const open = openAttempt(request);
    const last = request.paymentAttempts.at(-1) ?? null;
    return {
        canPay: payable, walletBalance: viewer.walletBalance ?? 0,
        walletCovers: toCents(viewer.walletBalance ?? 0) >= toCents(request.totalCost),
        blockedReason: payable && !open ? await paymentBlockedReason(request) : null,
        gatewayProvider: activeGatewayProvider(),
        openAttempt: payable && open ? serializePaymentAttempt(open, request._id) : null,
        lastAttempt: last && !open ? serializePaymentAttempt(last, request._id) : null,
    };
}
