import mongoose from "mongoose";
import ExtraHoursRequest, { EXTRA_HOURS_STATUSES } from "../models/ExtraHoursRequest.js";
import ExtraHoursFinancialRecord from "../models/ExtraHoursFinancialRecord.js";
import { Student } from "../models/User.js";
import { buildFinancialDocument, streamFinancialDocumentPdf } from "../services/extraHoursDocuments.js";
import { exportFinancialRecords, getFinancialRecord, listFinancialRecords, reverseFinancialRecord, serializeStaffFinancialRecord } from "../services/extraHoursFinancials.js";
import { confirmDeferredInstallment, describeDeferredConfirmation } from "../services/extraHoursDeferred.js";
import { getExtraHoursOptions } from "../services/extraHoursOptions.js";
import {
    cancelGatewayPayment, getGatewayPayment, payFromWallet, serializeOwnPayment, serializePaymentAttempt,
    startGatewayPayment, syncGatewayPayment,
} from "../services/extraHoursPayments.js";
import { chooseExtraHoursSettlement, readStudentPagination, serializeExtraHoursFinancialRecord } from "../services/extraHoursSettlement.js";
import {
    extraHoursError, requireExtraHoursId, previewExtraHoursRequest, submitExtraHoursRequest, findVisibleExtraHoursRequest,
    decideExtraHoursRequest, withdrawExtraHoursRequest, serializeExtraHoursRequest,
    notifyExtraHoursChange, readExtraHoursListQuery,
} from "../services/extraHoursWorkflow.js";

function respond(handler) {
    return async (req, res, next) => {
        try { await handler(req, res); }
        catch (error) {
            if (error.code === 11000) return next(extraHoursError(409, "An unresolved request already exists for this student and term."));
            if (error.name === "VersionError" || error.name === "DocumentNotFoundError") return next(extraHoursError(409, "This request changed while saving. Reload it and try again."));
            // Database validation text names fields, so log it and say something the reader can act on.
            if (error.name === "ValidationError") {
                console.error("[extra-hours validation]", error.message);
                return next(extraHoursError(400, "Some of the request details are not valid. Reload the page and try again."));
            }
            return next(error);
        }
    };
}

export const extraHoursOptions = respond(async (req, res) => res.json(await getExtraHoursOptions(req.user, req.query)));
export const previewExtraHours = respond(async (req, res) => res.json(await previewExtraHoursRequest(req.user, req.body)));

export const createExtraHours = respond(async (req, res) => {
    const request = await submitExtraHoursRequest(req.user, req.body);
    const notificationWarning = await notifyExtraHoursChange(request, req.user, "submitted");
    res.status(201).json({ message: "Extra-hours request submitted.", notificationWarning,
        request: await serializeExtraHoursRequest(request, req.user) });
});

export const listExtraHours = respond(async (req, res) => {
    const { page, limit, filter, term, student, studentId } = readExtraHoursListQuery(req.query);
    if (req.query.sort !== undefined && !["created", "updated", "waiting"].includes(req.query.sort)) throw extraHoursError(400, "Unknown request sort order.");
    const order = req.query.sort === "updated" ? { updatedAt: -1, _id: -1 } : { createdAt: -1, _id: -1 };
    // Cast here: the waiting-first aggregation below doesn't convert IDs the way find() does.
    if (term) filter.academicTerm = new mongoose.Types.ObjectId(term);
    const studentFilter = {};
    // An advisor's own list (the dashboard) covers their students; a student's record may
    // show that student's requests to any advisor in the advising system.
    if (req.user.permissionRole === "advisor" && !student) studentFilter.advisor = req.user._id;
    if (student) studentFilter._id = student;
    if (studentId) studentFilter.studentId = new RegExp(studentId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    if (Object.keys(studentFilter).length) {
        const students = await Student.find(studentFilter).select("_id");
        filter.student = { $in: students.map((item) => item._id) };
    }
    const [records, total] = await Promise.all([
        // sort=waiting puts requests waiting for a decision first, then newest (requests-and-decisions.md).
        req.query.sort === "waiting"
            ? ExtraHoursRequest.aggregate([
                { $match: filter },
                { $addFields: { waitingOrder: { $cond: [{ $eq: ["$status", "pending"] }, 0, 1] } } },
                { $sort: { waitingOrder: 1, createdAt: -1, _id: -1 } },
                { $skip: (page - 1) * limit },
                { $limit: limit },
                { $project: { waitingOrder: 0 } },
            ]).then((rows) => rows.map((row) => ExtraHoursRequest.hydrate(row)))
            : ExtraHoursRequest.find(filter).sort(order).skip((page - 1) * limit).limit(limit),
        ExtraHoursRequest.countDocuments(filter),
    ]);
    res.json({ records: await Promise.all(records.map((request) => serializeExtraHoursRequest(request, req.user))),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
});

// The detail page also links a settled request to its financial record, and tells the owning
// student whether they can pay now.
async function serializeRequestDetail(request, viewer) {
    const view = await serializeExtraHoursRequest(request, viewer);
    const owner = viewer.permissionRole === "advising_student";
    const record = viewer.permissionRole === "advisor" ? null : await ExtraHoursFinancialRecord.findOne({ request: request._id }).select("_id");
    return { ...view, financialRecordId: record?._id ?? null,
        ...(owner && { payment: await serializeOwnPayment(request, viewer), deferred: await describeDeferredConfirmation(request) }) };
}

export const getExtraHours = respond(async (req, res) => {
    const request = await findVisibleExtraHoursRequest(req.user, req.params.id);
    res.json({ request: await serializeRequestDetail(request, req.user) });
});

export const decideExtraHours = respond(async (req, res) => {
    const request = await decideExtraHoursRequest(req.user, req.params.id, req.body);
    const action = request.status === "rejected" ? "rejected" : "approved";
    const notificationWarning = await notifyExtraHoursChange(request, req.user, action);
    res.json({ message: action === "approved" ? "Request approved. Hours remain inactive until settlement is confirmed." : "Request rejected.",
        notificationWarning, request: await serializeExtraHoursRequest(request, req.user) });
});

export const withdrawExtraHours = respond(async (req, res) => {
    const request = await withdrawExtraHoursRequest(req.user, req.params.id, req.body);
    const notificationWarning = await notifyExtraHoursChange(request, req.user, "withdrawn");
    res.json({ message: "Request withdrawn.", notificationWarning, request: await serializeExtraHoursRequest(request, req.user) });
});

export const listMyExtraHours = respond(async (req, res) => {
    const { page, limit } = readStudentPagination(req.query);
    const filter = { student: req.user._id };
    if (req.query.status !== undefined) {
        if (typeof req.query.status !== "string" || !EXTRA_HOURS_STATUSES.includes(req.query.status)) {
            throw extraHoursError(400, "Unknown extra-hours request status.");
        }
        filter.status = req.query.status;
    }
    const [records, total] = await Promise.all([
        ExtraHoursRequest.find(filter).sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
        ExtraHoursRequest.countDocuments(filter),
    ]);
    res.json({ records: await Promise.all(records.map((request) => serializeExtraHoursRequest(request, req.user))),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
});

export const chooseMyExtraHoursSettlement = respond(async (req, res) => {
    const { request, replayed } = await chooseExtraHoursSettlement(req.user, req.params.id, req.body);
    const notificationWarning = !replayed && await notifyExtraHoursChange(request, req.user, "settlement_choice");
    res.json({ request: await serializeRequestDetail(request, req.user), replayed, notificationWarning,
        message: replayed ? "Your settlement option was already confirmed. The current request status is shown below."
            : request.settlementOption === "pay_now" ? "Pay Now selected. Payment is still required before hours can be activated."
            : "Next Installment selected. Confirmation is still required before a charge or hours can be applied." });
});

// Req 92: confirming adds the approved amount to the next installment and activates the hours.
export const confirmMyDeferredInstallment = respond(async (req, res) => {
    const { request, replayed } = await confirmDeferredInstallment(req.user, req.params.id, req.body);
    const notificationWarning = !replayed && await notifyExtraHoursChange(request, req.user, "deferred");
    res.json({ request: await serializeRequestDetail(await ExtraHoursRequest.findById(request._id), req.user), replayed, notificationWarning,
        message: replayed ? "This charge was already added to your next installment. The current request status is shown below."
            : "Added to your next university installment. Nothing was charged now, and your approved hours and courses are active." });
});

export const listMyExtraHoursFinancialRecords = respond(async (req, res) => {
    const { page, limit } = readStudentPagination(req.query);
    const filter = { student: req.user._id };
    const [records, total] = await Promise.all([
        ExtraHoursFinancialRecord.find(filter).populate("academicTerm", "academicYear season")
            .sort({ recordedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
        ExtraHoursFinancialRecord.countDocuments(filter),
    ]);
    res.json({ records: records.map(serializeExtraHoursFinancialRecord), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
});

export const listStaffExtraHoursFinancials = respond(async (req, res) => res.json(await listFinancialRecords(req.user, req.query)));

export const reverseExtraHoursFinancial = respond(async (req, res) => {
    const result = await reverseFinancialRecord(req.user, req.params.id, req.body);
    const request = await ExtraHoursRequest.findById(result.requestId);
    const record = await ExtraHoursFinancialRecord.findById(result.recordId)
        .populate("student", "fullName studentId").populate("academicTerm", "academicYear season");
    const notificationWarning = !result.replayed && await notifyExtraHoursChange(request, req.user, record.status);
    res.json({ ...result, record: serializeStaffFinancialRecord(record), notificationWarning,
        message: result.replayed ? "This charge was already reversed. No additional financial change was made."
            : record.status === "refunded" ? "Charge refunded to the student's wallet and related extra hours revoked."
            : "Unpaid installment charge cancelled and related extra hours revoked. No wallet credit was made." });
});

/* ---------- Paying now (Reqs 91, 93) ---------- */

// The wallet balance on req.user was read before the payment.
async function ownRequestAfterPayment(request, user) {
    const current = await Student.findById(user._id);
    return serializeRequestDetail(await ExtraHoursRequest.findById(request._id), current);
}

async function respondToPayment(req, res, { request, attempt, changed, resumed }, pendingMessage) {
    const notificationWarning = Boolean(changed && ["succeeded", "failed"].includes(attempt.status)
        && await notifyExtraHoursChange(request, req.user, attempt.status === "succeeded" ? "paid" : "payment_failed"));
    const message = {
        pending: pendingMessage ?? "The payment gateway has not finished this payment yet.",
        succeeded: "Payment successful. Your extra hours are active and the courses were added to your draft schedule.",
        failed: attempt.failureReason, cancelled: attempt.failureReason,
    }[attempt.status];
    res.json({ message, notificationWarning, resumed, payment: serializePaymentAttempt(attempt, request._id), request: await ownRequestAfterPayment(request, req.user) });
}

export const payExtraHoursFromWallet = respond(async (req, res) => {
    const { request, replayed } = await payFromWallet(req.user, req.params.id, req.body);
    const notificationWarning = !replayed && await notifyExtraHoursChange(request, req.user, "paid");
    res.json({ replayed, notificationWarning, request: await ownRequestAfterPayment(request, req.user),
        message: replayed ? "This request was already paid. Nothing more was taken."
            : "Payment successful. Your extra hours are active and the courses were added to your draft schedule." });
});

export const startExtraHoursGatewayPayment = respond(async (req, res) => respondToPayment(req, res,
    await startGatewayPayment(req.user, req.params.id, req.body), "Continue to the payment gateway to finish paying."));

export const getExtraHoursGatewayPayment = respond(async (req, res) => respondToPayment(req, res,
    await getGatewayPayment(req.user, req.params.id, req.params.paymentId)));

export const syncExtraHoursGatewayPayment = respond(async (req, res) => respondToPayment(req, res,
    await syncGatewayPayment(req.user, req.params.id, req.params.paymentId)));

export const cancelExtraHoursGatewayPayment = respond(async (req, res) => respondToPayment(req, res,
    await cancelGatewayPayment(req.user, req.params.id, req.params.paymentId)));



/* ---------- Receipts and confirmations (Req 94) ---------- */

async function findOwnDocument(req) {
    requireExtraHoursId(req.params.id, "financialRecordId");
    const record = await ExtraHoursFinancialRecord.findOne({ _id: req.params.id, student: req.user._id })
        .populate("student", "fullName studentId email").populate("academicTerm", "academicYear season").populate("request");
    if (!record?.request) throw extraHoursError(404, "Financial record not found.");
    return buildFinancialDocument(record);
}

export const getMyFinancialDocument = respond(async (req, res) => res.json({ document: await findOwnDocument(req) }));
export const downloadMyFinancialDocument = respond(async (req, res) => streamFinancialDocumentPdf(res, await findOwnDocument(req)));

/* ---------- Staff financial records (Reqs 101, 127) ---------- */

export const getStaffExtraHoursFinancial = respond(async (req, res) => res.json({ record: await getFinancialRecord(req.user, req.params.id) }));

export const exportStaffExtraHoursFinancials = respond(async (req, res) => {
    const { csv, filename } = await exportFinancialRecords(req.user, req.query);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(csv);
});
