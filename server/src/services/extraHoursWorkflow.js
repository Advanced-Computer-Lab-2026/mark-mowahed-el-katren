import { createHash } from "node:crypto";
import mongoose from "mongoose";
import ExtraHoursRequest, { EXTRA_HOURS_STATUSES } from "../models/ExtraHoursRequest.js";
import User, { Student } from "../models/User.js";
import { calculateExtraHoursEligibilityAndPricing } from "./extraHoursEligibility.js";
import { notifyUser } from "../utils/notifyUser.js";

export function extraHoursError(statusCode, message) {
    return Object.assign(new Error(message), { statusCode });
}
export function requireExtraHoursId(value, label) {
    if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
        throw extraHoursError(400, `${label} must be a valid database id.`);
    }
    return value;
}
export async function requireAssignedExtraHoursStudent(viewer, studentId) {
    requireExtraHoursId(studentId, "studentId");
    const student = await Student.findById(studentId);
    if (!student) throw extraHoursError(404, "Advising student not found.");
    if (viewer.permissionRole !== "advisor" || !viewer.inAdvisingSystem
        || !student.advisor?.equals(viewer._id)) {
        throw extraHoursError(403, "Only the student's assigned advisor in the advising system may submit or withdraw requests.");
    }
    if (!student.isActive || student.studentType !== "advising") {
        throw extraHoursError(400, "An active advising student is required.");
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
            rulesVersion: eligibility.rulesVersion,
            graduation: { studentId: graduation.studentId, academicTermId: graduation.academicTermId,
                verified: graduation.verified, withinOneYear: graduation.withinOneYear,
                source: graduation.source, reference: graduation.reference ?? null },
        },
    };
    return createHash("sha256").update(JSON.stringify(facts)).digest("hex");
}

export async function previewExtraHoursRequest(viewer, body) {
    await requireAssignedExtraHoursStudent(viewer, body?.studentId);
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
    if (viewer.permissionRole === "advisor" && viewer.inAdvisingSystem) {
        const assigned = await Student.exists({ _id: request.student, advisor: viewer._id, studentType: "advising" });
        if (assigned) return request;
    }
    if (viewer.permissionRole === "advising_student" && request.student.equals(viewer._id)
        && request.coordinatorDecision.decision === "approved") return request;
    throw extraHoursError(404, "Extra-hours request not found.");
}

function assertPendingVersion(request, version) {
    if (version !== undefined && (!Number.isSafeInteger(version) || version < 0)) {
        throw extraHoursError(400, "version must be a non-negative integer.");
    }
    if (request.status !== "pending" || (version !== undefined && version !== request.__v)) {
        throw extraHoursError(409, "This request has changed or already received a decision. Reload it before continuing.");
    }
}

export async function decideExtraHoursRequest(viewer, id, body) {
    if (viewer.permissionRole !== "coordinator") throw extraHoursError(403, "Only a coordinator can decide extra-hours requests.");
    if (!["approve", "reject"].includes(body?.action)) throw extraHoursError(400, "action must be approve or reject.");
    if (typeof body.responseNote !== "string" || !body.responseNote.trim() || body.responseNote.trim().length > 1000) {
        throw extraHoursError(400, "A response note of 1 to 1000 characters is required.");
    }
    const request = await findVisibleExtraHoursRequest(viewer, id);
    assertPendingVersion(request, body.version);
    let validatedAt = null;
    if (body.action === "approve") {
        const student = await Student.findById(request.student);
        if (!student?.advisor?.equals(request.advisor)) throw extraHoursError(409, "The student's assigned advisor changed. Reject or withdraw this request and submit a new one.");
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
    await requireAssignedExtraHoursStudent(viewer, String(request.student));
    if (!request.advisor.equals(viewer._id)) throw extraHoursError(403, "Only the requesting advisor may withdraw this request.");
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
        id: request._id, version: request.__v, status: request.status,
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
            kind: "payment", available: false,
            message: "Payment is not available yet. Your Pay Now choice is saved; no money has been taken and hours remain inactive.",
        } : request.status === "awaiting_deferred_confirmation" ? {
            kind: "installment_confirmation", available: false,
            message: "Installment confirmation is not available yet. Your choice is saved; no charge has been added and hours remain inactive.",
        } : null,
        withdrawnAt: request.withdrawnAt, createdAt: request.createdAt, updatedAt: request.updatedAt,
        history: request.history.map((event) => ({ id: event._id, action: event.action, actor: person(event.actor),
            fromStatus: event.fromStatus, toStatus: event.toStatus, at: event.at, note: event.note })),
        canDecide: viewer.permissionRole === "coordinator" && request.status === "pending",
        canWithdraw: viewer.permissionRole === "advisor" && viewer.inAdvisingSystem && request.status === "pending"
            && Boolean(request.advisor?._id.equals(viewer._id)) && request.student?.isActive
            && Boolean(request.student?.advisor?.equals(viewer._id)),
    };
}

/** Delivery is post-save and cannot turn a committed action into an API failure. */
export async function notifyExtraHoursChange(request, actor, action) {
    try {
        const recipients = ["submitted", "withdrawn"].includes(action)
            ? await User.find({ role: "coordinator", isActive: true })
            : await User.find({ _id: { $in: [request.student, request.advisor] }, isActive: true });
        const student = await Student.findById(request.student).select("studentId fullName");
        const studentLabel = student?.studentId ? `student ${student.studentId} (${student.fullName})` : "the student";
        const title = action === "settlement_choice" ? "Extra-hours settlement option confirmed" : `Extra-hours request ${action}`;
        const message = action === "settlement_choice"
            ? `The settlement option selected for ${studentLabel} is ${request.settlementOption === "pay_now" ? "Pay Now" : "Next University Installment"}. Settlement is still pending; hours have not been activated.`
            : `The extra-hours request for ${studentLabel} was ${action}. ${action === "approved" ? "The student must choose a settlement option before hours can be activated." : "Open extra-hours requests to view the details."}`;
        const results = await Promise.allSettled(recipients.map((recipient) => notifyUser(recipient, {
            type: `extra_hours_${action}`, title, message, sender: actor,
        })));
        return results.some((result) => result.status === "rejected" || !result.value?.emailSent);
    } catch (error) {
        console.error("[extra-hours notifications]", error.message);
        return true;
    }
}

export function readExtraHoursListQuery(query) {
    const scalar = (name) => {
        const value = query[name];
        if (value === undefined || value === "") return null;
        if (typeof value !== "string" || value.length > 100) throw extraHoursError(400, `${name} must be a single value of at most 100 characters.`);
        return value.trim() || null;
    };
    const number = (name, fallback, maximum) => {
        const value = scalar(name);
        if (value === null) return fallback;
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1 || Number(value) > maximum) {
            throw extraHoursError(400, `${name} must be a whole number between 1 and ${maximum}.`);
        }
        return Number(value);
    };
    const status = scalar("status");
    if (status && !EXTRA_HOURS_STATUSES.includes(status)) throw extraHoursError(400, "Unknown extra-hours request status.");
    const term = scalar("term");
    const student = scalar("student");
    if (term) requireExtraHoursId(term, "term");
    if (student) requireExtraHoursId(student, "student");
    return { status, term, student, studentId: scalar("studentId"), page: number("page", 1, 100000), limit: number("limit", 25, 100) };
}
