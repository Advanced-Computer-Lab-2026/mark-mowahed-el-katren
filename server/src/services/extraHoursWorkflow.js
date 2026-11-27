import { createHash } from "node:crypto";
import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import ExtraHoursRequest, { EXTRA_HOURS_STATUSES, SETTLEMENT_OPTIONS } from "../models/ExtraHoursRequest.js";
import User, { Student } from "../models/User.js";
import { calculateExtraHoursEligibilityAndPricing } from "./extraHoursEligibility.js";
import { requestReference, SETTLEMENT_STATUSES, settlementStatus, settlementStatusFilter } from "../utils/extraHoursStatus.js";
import { notifyUser } from "../utils/notifyUser.js";

export function extraHoursError(statusCode, message) {
    return Object.assign(new Error(message), { statusCode });
}
// Field names never reach the reader: say which record the address or form named.
const ID_LABELS = { studentId: "student", student: "student", advisor: "advisor", academicTermId: "academic term", term: "academic term", requestId: "request", excludeRequestId: "request", financialRecordId: "financial record", offeringId: "course" };
export function requireExtraHoursId(value, label) {
    if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
        throw extraHoursError(400, `The selected ${ID_LABELS[label] ?? "record"} is not valid.`);
    }
    return value;
}
// Req 83 names the Advisor without limiting it to the assigned one, and Reqs 50 and 53 let
// any advisor in the advising system work on any advising student.
export async function requireExtraHoursStudent(viewer, studentId) {
    requireExtraHoursId(studentId, "studentId");
    const student = await Student.findById(studentId);
    if (!student || student.studentType !== "advising") throw extraHoursError(404, "Advising student not found.");
    if (viewer.permissionRole !== "advisor" || !viewer.inAdvisingSystem) {
        throw extraHoursError(403, "Only an advisor in the advising system can request extra hours.");
    }
    if (!student.isActive) {
        throw extraHoursError(409, "This student's account is deactivated, so extra hours can't be requested.");
    }
    return student;
}

// Compare the same stable economic/eligibility facts at preview, submission and
// approval. checkedAt is deliberately excluded; the immutable original remains.
export function extraHoursQuoteFingerprint(quote) {
    const eligibility = quote.eligibility;
    const graduation = eligibility.graduation;
    const facts = {
        items: [...quote.requestedCourses].map((item) => ({
            course: String(item.course), offering: String(item.offering),
            canonicalCode: item.canonicalCode, title: item.title,
            courseCreditHours: item.courseCreditHours, requestedExtraHours: item.requestedExtraHours,
            isRepeated: item.isRepeated, ratePerHour: item.ratePerHour, costSubtotal: item.costSubtotal,
        })).sort((left, right) => left.offering.localeCompare(right.offering)),
        totalCourseCreditHours: quote.totalCourseCreditHours,
        totalExtraHours: quote.totalExtraHours, totalCost: quote.totalCost, currency: quote.currency,
        eligibility: {
            schedule: String(eligibility.schedule), scheduleVersion: eligibility.scheduleVersion,
            gpa: eligibility.gpa, currentSemester: eligibility.currentSemester,
            baseAllowance: eligibility.baseAllowance, standardAllowance: eligibility.standardAllowance,
            currentSelectedHours: eligibility.currentSelectedHours, existingActiveExtraHours: eligibility.existingActiveExtraHours,
            projectedTotalHours: eligibility.projectedTotalHours, maximumExtraHours: eligibility.maximumExtraHours,
            isBachelorProject: Boolean(eligibility.isBachelorProject),
            rulesVersion: eligibility.rulesVersion,
            graduation: { studentId: graduation.studentId, academicTermId: graduation.academicTermId,
                verified: graduation.verified, withinOneYear: graduation.withinOneYear,
                source: graduation.source, reference: graduation.reference ?? null },
        },
    };
    return createHash("sha256").update(JSON.stringify(facts)).digest("hex");
}

export async function previewExtraHoursRequest(viewer, body) {
    await requireExtraHoursStudent(viewer, body?.studentId);
    const quote = await calculateExtraHoursEligibilityAndPricing({
        studentId: body.studentId, academicTermId: body.academicTermId, requestedItems: body.requestedItems,
    });
    return { quote, quoteFingerprint: extraHoursQuoteFingerprint(quote) };
}

export async function submitExtraHoursRequest(viewer, body) {
    if (typeof body?.reason !== "string" || !body.reason.trim() || body.reason.trim().length > 1000) {
        throw extraHoursError(400, "A reason of 1 to 1000 characters is required.");
    }
    if (typeof body.quoteFingerprint !== "string" || !/^[a-f0-9]{64}$/.test(body.quoteFingerprint)) {
        throw extraHoursError(400, "Preview the request before submitting it.");
    }
    const { quote, quoteFingerprint } = await previewExtraHoursRequest(viewer, body);
    if (body.quoteFingerprint !== quoteFingerprint) {
        throw extraHoursError(409, "The draft, eligibility or price changed. Preview the request again before submitting.");
    }
    // Ensure the partial unique index exists before relying on it for concurrency.
    await ExtraHoursRequest.init();
    return ExtraHoursRequest.create({
        ...quote, student: body.studentId, advisor: viewer._id, academicTerm: body.academicTermId,
        reason: body.reason.trim(), status: "pending",
        history: [{ action: "submitted", actor: viewer._id, fromStatus: null, toStatus: "pending", note: body.reason.trim() }],
    });
}

export async function findVisibleExtraHoursRequest(viewer, id) {
    requireExtraHoursId(id, "requestId");
    const request = await ExtraHoursRequest.findById(id);
    if (!request) throw extraHoursError(404, "Extra-hours request not found.");
    if (["coordinator", "administrator"].includes(viewer.permissionRole)) return request;
    if (viewer.permissionRole === "advisor" && viewer.inAdvisingSystem) return request;
    if (viewer.permissionRole === "advising_student" && request.student.equals(viewer._id)) return request;
    throw extraHoursError(404, "Extra-hours request not found.");
}

function assertPendingVersion(request, version) {
    if (version !== undefined && (!Number.isSafeInteger(version) || version < 0)) {
        throw extraHoursError(400, "Reload the request and try again.");
    }
    if (request.status !== "pending" || (version !== undefined && version !== request.__v)) {
        throw extraHoursError(409, "This request has changed or already received a decision. Reload it before continuing.");
    }
}

export async function decideExtraHoursRequest(viewer, id, body) {
    if (viewer.permissionRole !== "coordinator") throw extraHoursError(403, "Only a coordinator can decide extra-hours requests.");
    if (!["approve", "reject"].includes(body?.action)) throw extraHoursError(400, "Choose approve or reject.");
    if (typeof body.responseNote !== "string" || !body.responseNote.trim() || body.responseNote.trim().length > 1000) {
        throw extraHoursError(400, "A response note of 1 to 1000 characters is required.");
    }
    const request = await findVisibleExtraHoursRequest(viewer, id);
    assertPendingVersion(request, body.version);
    let validatedAt = null;
    if (body.action === "approve") {
        const quote = await calculateExtraHoursEligibilityAndPricing({
            studentId: request.student, academicTermId: request.academicTerm, excludeRequestId: request._id,
            requestedItems: request.requestedCourses.map((item) => ({ offeringId: item.offering, requestedExtraHours: item.requestedExtraHours })),
        });
        if (extraHoursQuoteFingerprint(quote) !== extraHoursQuoteFingerprint(request)) {
            throw extraHoursError(409, "The draft, eligibility or itemized price changed since submission. Reject or withdraw this request and submit a fresh one.");
        }
        validatedAt = quote.eligibility.checkedAt;
    }
    const status = body.action === "approve" ? "awaiting_payment_choice" : "rejected";
    request.status = status;
    request.coordinatorDecision = {
        decidedBy: viewer._id, decision: body.action === "approve" ? "approved" : "rejected",
        responseNote: body.responseNote.trim(), decidedAt: new Date(), eligibilityValidatedAt: validatedAt,
    };
    request.history.push({ action: body.action === "approve" ? "approved" : "rejected", actor: viewer._id,
        fromStatus: "pending", toStatus: status, note: body.responseNote.trim() });
    // One atomic version-checked document save: a concurrent withdrawal/decision
    // can never also win. Approval deliberately never changes schedule or wallet.
    return request.save();
}

export async function withdrawExtraHoursRequest(viewer, id, body) {
    const request = await findVisibleExtraHoursRequest(viewer, id);
    // Req 96: the advisor who submitted the request withdraws it.
    if (viewer.permissionRole !== "advisor" || !request.advisor.equals(viewer._id)) {
        throw extraHoursError(403, "Only the advisor who submitted this request can withdraw it.");
    }
    assertPendingVersion(request, body?.version);
    request.status = "withdrawn";
    request.withdrawnBy = viewer._id;
    request.withdrawnAt = new Date();
    request.history.push({ action: "withdrawn", actor: viewer._id, fromStatus: "pending", toStatus: "withdrawn" });
    return request.save();
}

export async function serializeExtraHoursRequest(request, viewer) {
    await request.populate([
        { path: "student", select: "fullName studentId email major currentSemester gpa advisor isActive" },
        { path: "advisor", select: "fullName email" },
        { path: "academicTerm", select: "academicYear season" },
        { path: "coordinatorDecision.decidedBy", select: "fullName" },
        { path: "history.actor", select: "fullName" },
    ]);
    const person = (user) => user ? { id: user._id, fullName: user.fullName, email: user.email } : null;
    return {
        id: request._id, reference: requestReference(request._id), version: request.__v, status: request.status,
        settlementStatus: settlementStatus(request),
        student: request.student ? { ...person(request.student), studentId: request.student.studentId,
            major: request.student.major, currentSemester: request.student.currentSemester, gpa: request.student.gpa } : null,
        advisor: person(request.advisor),
        academicTerm: request.academicTerm ? { id: request.academicTerm._id, academicYear: request.academicTerm.academicYear, season: request.academicTerm.season } : null,
        requestedCourses: request.requestedCourses, totalCourseCreditHours: request.totalCourseCreditHours,
        totalExtraHours: request.totalExtraHours, totalCost: request.totalCost, currency: request.currency,
        eligibility: request.eligibility, reason: request.reason,
        coordinatorDecision: { decision: request.coordinatorDecision.decision, responseNote: request.coordinatorDecision.responseNote,
            decidedAt: request.coordinatorDecision.decidedAt, decidedBy: person(request.coordinatorDecision.decidedBy),
            eligibilityValidatedAt: request.coordinatorDecision.eligibilityValidatedAt },
        settlementOption: request.settlementOption, settlementSelectedAt: request.settlementSelectedAt,
        canChooseSettlement: viewer.permissionRole === "advising_student" && Boolean(request.student?._id.equals(viewer._id))
            && request.status === "awaiting_payment_choice" && request.coordinatorDecision.decision === "approved",
        settlementNextStep: request.status === "awaiting_payment" ? {
            kind: "payment", available: true,
            message: settlementStatus(request) === "payment_failed"
                ? "The last payment did not go through. The extra hours stay inactive until a payment succeeds."
                : "Payment is still due. The extra hours stay inactive until a payment succeeds.",
        } : request.status === "awaiting_deferred_confirmation" ? {
            kind: "installment_confirmation", available: true,
            message: "Confirm the charge to add it to your next university installment. Until you confirm, no charge is added and the extra hours stay inactive.",
        } : null,
        withdrawnAt: request.withdrawnAt, createdAt: request.createdAt, updatedAt: request.updatedAt,
        history: request.history.map((event) => ({ id: event._id, action: event.action, actor: person(event.actor),
            fromStatus: event.fromStatus, toStatus: event.toStatus, at: event.at, note: event.note })),
        canDecide: viewer.permissionRole === "coordinator" && request.status === "pending",
        canWithdraw: viewer.permissionRole === "advisor" && viewer.inAdvisingSystem && request.status === "pending"
            && Boolean(request.advisor?._id.equals(viewer._id)),
    };
}

/** Delivery is post-save and cannot turn a committed action into an API failure. */
export async function notifyExtraHoursChange(request, actor, action) {
    try {
        const studentId = request.student?._id ?? request.student;
        const advisorId = request.advisor?._id ?? request.advisor;
        // Req 120: a newly submitted request needs Coordinator action. A withdrawal
        // removes that work from the queue, so update the student/Advisor instead.
        const recipients = action === "submitted"
            ? await User.find({ role: "coordinator", isActive: true })
            // A failed payment is only the student's to retry (Req 93).
            : await User.find({ _id: { $in: action === "payment_failed" ? [studentId] : [studentId, advisorId] }, isActive: true });
        // Name the student, term and courses, never database IDs.
        const [student, term] = await Promise.all([
            Student.findById(studentId).select("fullName studentId"),
            AcademicTerm.findById(request.academicTerm?._id ?? request.academicTerm).select("academicYear season"),
        ]);
        const who = student ? `${student.fullName}${student.studentId ? ` (${student.studentId})` : ""}` : "a student";
        const subject = `the extra-hours request for ${who}${term ? `, ${term.season} ${term.academicYear}` : ""}`;
        const courses = request.requestedCourses.map((item) => item.canonicalCode).join(", ");
        const messages = {
            submitted: `An advisor submitted ${subject}: ${courses}, ${request.totalExtraHours} extra hours. It is waiting for a coordinator's decision.`,
            withdrawn: `The advisor withdrew ${subject}.`,
            approved: `A coordinator approved ${subject}. The student must choose Pay Now or the next university installment before the hours are activated.`,
            rejected: `A coordinator rejected ${subject}. Open the request to read the response note.`,
            settlement_choice: `${student?.fullName ?? "The student"} chose ${request.settlementOption === "pay_now" ? "Pay Now" : "the next university installment"} for ${subject}. Settlement is still pending, so the hours aren't active yet.`,
            paid: `The payment for ${subject} succeeded. The extra hours are active and the courses were added to the draft schedule.`,
            // Req 117: sent by the Req 92 installment confirmation once it moves the request to "deferred".
            deferred: `The charge for ${subject} was added to the student's next university installment. Nothing is charged now, and the extra hours are active.`,
            payment_failed: `The gateway payment for ${subject} failed. No hours or courses were applied. You can retry it from the request.`,
            refunded: `The payment for ${subject} was refunded to the student's wallet, and its extra hours were revoked.`,
            cancelled: `The unpaid installment charge for ${subject} was cancelled, and its extra hours were revoked.`,
        };
        const title = { settlement_choice: "Extra-hours settlement option confirmed", paid: "Extra-hours payment received",
            deferred: "Extra-hours charge added to next installment", payment_failed: "Extra-hours payment failed" }[action]
            ?? `Extra-hours request ${action}`;
        const message = messages[action] ?? `There is an update to ${subject}.`;
        const results = await Promise.allSettled(recipients.map((recipient) => notifyUser(recipient, {
            type: `extra_hours_${action}`, title, message, sender: actor,
            // Lets the notification open this request (2026-11-27). Older notifications have no link and fall back to the list.
            relatedResource: "extra_hours_request", relatedResourceId: request._id,
        })));
        return results.some((result) => result.status === "rejected"
            || !result.value?.emailSent || !result.value?.notificationCreated);
    } catch (error) {
        console.error("[extra-hours notifications]", error.message);
        return true;
    }
}

export function readExtraHoursListQuery(query) {
    const scalar = (name) => {
        const value = query[name];
        if (value === undefined || value === "") return null;
        if (typeof value !== "string" || value.length > 100) throw extraHoursError(400, "A search or filter value is not valid. Clear the filters and try again.");
        return value.trim() || null;
    };
    const number = (name, fallback, maximum) => {
        const value = scalar(name);
        if (value === null) return fallback;
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1 || Number(value) > maximum) {
            throw extraHoursError(400, `The ${name === "page" ? "page number" : "page size"} must be a whole number from 1 to ${maximum}.`);
        }
        return Number(value);
    };
    const oneOf = (name, allowed, message) => {
        const value = scalar(name);
        if (value && !allowed.includes(value)) throw extraHoursError(400, message);
        return value;
    };
    const status = oneOf("status", EXTRA_HOURS_STATUSES, "Unknown extra-hours request status.");
    // Req 86. "none" means no decision or no option yet.
    const decision = oneOf("decision", ["none", "approved", "rejected"], "Unknown coordinator decision.");
    const settlementOption = oneOf("settlementOption", ["none", ...SETTLEMENT_OPTIONS], "Unknown settlement option.");
    const settlement = oneOf("settlementStatus", SETTLEMENT_STATUSES, "Unknown settlement status.");
    const advisor = scalar("advisor");
    if (advisor) requireExtraHoursId(advisor, "advisor");
    const filter = { $and: [] };
    if (status) filter.$and.push({ status });
    if (decision) filter.$and.push({ "coordinatorDecision.decision": decision === "none" ? null : decision });
    if (settlementOption) filter.$and.push({ settlementOption: settlementOption === "none" ? null : settlementOption });
    if (settlement) filter.$and.push(settlementStatusFilter(settlement));
    // Cast here: the waiting-first aggregation does not convert IDs the way find() does.
    if (advisor) filter.$and.push({ advisor: new mongoose.Types.ObjectId(advisor) });
    if (!filter.$and.length) delete filter.$and;
    const term = scalar("term");
    const student = scalar("student");
    if (term) requireExtraHoursId(term, "term");
    if (student) requireExtraHoursId(student, "student");
    return { filter, term, student, studentId: scalar("studentId"), page: number("page", 1, 100000), limit: number("limit", 25, 100) };
}
