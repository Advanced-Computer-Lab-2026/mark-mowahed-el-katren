import mongoose from "mongoose";
import { EXTRA_HOURS_RULES_VERSION, getAdvisingAllowance } from "../services/advisingAllowance.js";

export const UNRESOLVED_EXTRA_HOURS_STATUSES = [
    "pending", "awaiting_payment_choice", "awaiting_payment", "awaiting_deferred_confirmation",
];
export const EXTRA_HOURS_STATUSES = [
    ...UNRESOLVED_EXTRA_HOURS_STATUSES, "rejected", "paid", "deferred", "withdrawn", "cancelled", "refunded",
];
export const SETTLEMENT_OPTIONS = ["pay_now", "deferred_installment"];
export const PAYMENT_ATTEMPT_STATUSES = ["pending", "succeeded", "failed", "cancelled"];
const ref = (model) => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required: true });
const wholeNumber = (min = 0, max = 34) => ({ type: Number, required: true, min, max, validate: Number.isInteger });

const requestedCourseSchema = new mongoose.Schema({
    course: ref("Course"),
    offering: ref("CourseOffering"),
    canonicalCode: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    courseCreditHours: wholeNumber(1, 60),
    requestedExtraHours: wholeNumber(1),
    isRepeated: { type: Boolean, required: true },
    ratePerHour: { type: Number, required: true, enum: [800, 1000] },
    costSubtotal: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
}, { _id: false });

const graduationSchema = new mongoose.Schema({
    studentId: { type: String, required: true },
    academicTermId: { type: String, required: true },
    verified: { type: Boolean, required: true },
    withinOneYear: { type: Boolean, required: true },
    source: { type: String, required: true },
    reference: { type: String, default: null },
}, { _id: false });

const eligibilitySchema = new mongoose.Schema({
    schedule: ref("StudentSchedule"),
    scheduleVersion: { ...wholeNumber(0, Number.MAX_SAFE_INTEGER) },
    gpa: { type: Number, required: true, min: 0.7, max: 5 },
    currentSemester: wholeNumber(3, 10),
    baseAllowance: wholeNumber(),
    standardAllowance: wholeNumber(),
    currentSelectedHours: wholeNumber(0, 600),
    existingActiveExtraHours: wholeNumber(),
    projectedTotalHours: wholeNumber(),
    maximumExtraHours: wholeNumber(),
    isBachelorProject: { type: Boolean, default: false },
    graduation: { type: graduationSchema, required: true },
    checkedAt: { type: Date, required: true },
    rulesVersion: { type: String, required: true, enum: [EXTRA_HOURS_RULES_VERSION] },
}, { _id: false });

const historyEventSchema = new mongoose.Schema({
    action: { type: String, required: true, enum: ["submitted", "approved", "rejected", "withdrawn", "settlement_choice", "paid", "deferred", "cancelled", "refunded",
        "payment_failed", "payment_cancelled"] },
    actor: ref("User"),
    fromStatus: { type: String, enum: [...EXTRA_HOURS_STATUSES, null], default: null },
    toStatus: { type: String, required: true, enum: EXTRA_HOURS_STATUSES },
    at: { type: Date, required: true, default: Date.now },
    note: { type: String, trim: true, maxlength: 1000, default: null },
    reference: { type: String, trim: true, default: null },
});

// One try at paying through the gateway (Reqs 91, 93). A failed or cancelled try takes no money and
// leaves the request awaiting payment; only a successful one creates a financial record.
// Embedded, so the request's version check allows one open try at a time. Never add card fields.
const paymentAttemptSchema = new mongoose.Schema({
    // Keep the retired value readable for historical records; services create only Stripe attempts.
    provider: { type: String, required: true, enum: ["sandbox", "stripe"], immutable: true },
    status: { type: String, required: true, enum: PAYMENT_ATTEMPT_STATUSES, default: "pending" },
    amount: { type: Number, required: true, min: 0.01, immutable: true },
    currency: { type: String, required: true, enum: ["EGP"], immutable: true },
    gatewayReference: { type: String, trim: true, maxlength: 200, default: null },
    checkoutUrl: { type: String, maxlength: 2000, default: null },
    transactionReference: { type: String, trim: true, maxlength: 200, default: null },
    startedAt: { type: Date, required: true, default: Date.now, immutable: true },
    finishedAt: { type: Date, default: null },
    failureReason: { type: String, trim: true, maxlength: 500, default: null },
});

const extraHoursRequestSchema = new mongoose.Schema({
    student: { ...ref("User"), immutable: true, index: true },
    advisor: { ...ref("User"), immutable: true, index: true },
    academicTerm: { ...ref("AcademicTerm"), immutable: true, index: true },
    requestedCourses: { type: [requestedCourseSchema], required: true, immutable: true },
    totalCourseCreditHours: { ...wholeNumber(1, 600), immutable: true },
    totalExtraHours: { ...wholeNumber(1), immutable: true },
    totalCost: { type: Number, required: true, min: 1, validate: Number.isSafeInteger, immutable: true },
    currency: { type: String, required: true, enum: ["EGP"], default: "EGP", immutable: true },
    eligibility: { type: eligibilitySchema, required: true, immutable: true },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    status: { type: String, required: true, enum: EXTRA_HOURS_STATUSES, default: "pending", index: true },
    coordinatorDecision: {
        decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        decision: { type: String, enum: ["approved", "rejected", null], default: null },
        responseNote: { type: String, trim: true, maxlength: 1000, default: null },
        decidedAt: { type: Date, default: null },
        eligibilityValidatedAt: { type: Date, default: null },
    },
    settlementOption: { type: String, enum: [...SETTLEMENT_OPTIONS, null], default: null },
    settlementSelectedAt: { type: Date, default: null },
    withdrawnAt: { type: Date, default: null },
    withdrawnBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    paymentAttempts: { type: [paymentAttemptSchema], default: [] },
    history: { type: [historyEventSchema], default: [] },
}, { timestamps: true, optimisticConcurrency: true });

extraHoursRequestSchema.pre("validate", function () {
    if (this.status === "awaiting_payment" && this.settlementOption !== "pay_now"
        || this.status === "awaiting_deferred_confirmation" && this.settlementOption !== "deferred_installment") {
        this.invalidate("settlementOption", "Settlement option must match the request's next step.");
    }
    if (this.settlementOption && !this.settlementSelectedAt) this.invalidate("settlementSelectedAt", "A confirmed settlement choice requires its selection date.");
    if (this.status === "awaiting_payment_choice" && this.settlementOption !== null) this.invalidate("settlementOption", "Awaiting-choice requests cannot already have a confirmed option.");
    if (!this.isNew) {
        for (const path of ["student", "advisor", "academicTerm", "requestedCourses", "totalCourseCreditHours", "totalExtraHours", "totalCost", "currency", "eligibility"]) {
            if (this.isModified(path)) this.invalidate(path, "Submitted eligibility and pricing snapshots cannot be edited; submit a new request.");
        }
    }
    const items = this.requestedCourses ?? [];
    if (!items.length) this.invalidate("requestedCourses", "At least one requested course is required.");
    const seenCourses = new Set();
    const seenOfferings = new Set();
    items.forEach((item, index) => {
        if (seenCourses.has(String(item.course)) || seenOfferings.has(String(item.offering))) {
            this.invalidate(`requestedCourses.${index}.course`, "Requested courses and offerings must be unique.");
        }
        seenCourses.add(String(item.course));
        seenOfferings.add(String(item.offering));
        if (item.requestedExtraHours > item.courseCreditHours) {
            this.invalidate(`requestedCourses.${index}.requestedExtraHours`, "Extra hours cannot exceed the course's full hours.");
        }
        if (item.ratePerHour !== (item.isRepeated ? 1000 : 800)
            || item.costSubtotal !== item.requestedExtraHours * item.ratePerHour) {
            this.invalidate(`requestedCourses.${index}.costSubtotal`, "Item pricing does not match its hours and repeated-course rate.");
        }
    });
    for (const [field, itemField] of [["totalCourseCreditHours", "courseCreditHours"], ["totalExtraHours", "requestedExtraHours"], ["totalCost", "costSubtotal"]]) {
        if (this[field] !== items.reduce((sum, item) => sum + item[itemField], 0)) {
            this.invalidate(field, "Request totals must equal their itemized sums.");
        }
    }
    if (this.eligibility) {
        const snapshot = this.eligibility;
        const graduated = snapshot.graduation?.verified && snapshot.graduation?.withinOneYear;
        try {
            const allowance = getAdvisingAllowance(snapshot);
            if (allowance.isProbation) this.invalidate("eligibility.gpa", "Probation students cannot receive extra hours.");
            if (snapshot.baseAllowance !== allowance.baseAllowance || snapshot.standardAllowance !== allowance.standardAllowance) {
                this.invalidate("eligibility.standardAllowance", "Stored allowances must match the semester and GPA rules.");
            }
        } catch (error) {
            this.invalidate("eligibility", error.message);
        }
        if (snapshot.isBachelorProject) {
            if (items.length > 4) {
                this.invalidate("requestedCourses", "A bachelor-project student may request at most 4 courses.");
            }
            if (snapshot.maximumExtraHours !== 34 || snapshot.existingActiveExtraHours + this.totalExtraHours > 34) {
                this.invalidate("totalExtraHours", "Total extra hours for a bachelor-project schedule cannot exceed 34.");
            }
            if (snapshot.projectedTotalHours !== snapshot.currentSelectedHours + this.totalCourseCreditHours
                || this.totalExtraHours !== this.totalCourseCreditHours
                || snapshot.projectedTotalHours > 34) {
                this.invalidate("eligibility.projectedTotalHours", "All courses taken with the bachelor project must be requested as extra hours within the 34-hour limit.");
            }
            if (snapshot.currentSelectedHours > snapshot.existingActiveExtraHours) {
                this.invalidate("eligibility.currentSelectedHours", "The starting draft must fit its existing settled extra hours.");
            }
        } else {
            const max = Math.min(34 - snapshot.standardAllowance, graduated ? 34 : 3);
            if (snapshot.maximumExtraHours !== max || snapshot.existingActiveExtraHours + this.totalExtraHours > max) {
                this.invalidate("totalExtraHours", "Cumulative extra hours exceed the applicable limit.");
            }
            if (snapshot.projectedTotalHours !== snapshot.currentSelectedHours + this.totalCourseCreditHours
                || this.totalExtraHours !== Math.max(0, snapshot.projectedTotalHours - snapshot.standardAllowance - snapshot.existingActiveExtraHours)) {
                this.invalidate("eligibility.projectedTotalHours", "Requested extra hours must equal the draft's additional overflow.");
            }
            if (snapshot.currentSelectedHours > snapshot.standardAllowance + snapshot.existingActiveExtraHours) {
                this.invalidate("eligibility.currentSelectedHours", "The starting draft must fit its existing usable allowance.");
            }
        }
        if (snapshot.graduation?.studentId !== String(this.student)
            || snapshot.graduation?.academicTermId !== String(this.academicTerm)) {
            this.invalidate("eligibility.graduation", "Graduation evidence must belong to this student and term.");
        }
        if ((snapshot.graduation?.withinOneYear && !snapshot.graduation?.verified)
            || (snapshot.graduation?.verified && !snapshot.graduation?.reference?.trim())) {
            this.invalidate("eligibility.graduation", "Verified graduation evidence requires a reference; unverified evidence cannot grant an exception.");
        }
    }
});

// Status-based partial uniqueness cannot drift from a separately stored isOpen flag.
// Requires MongoDB 6.0+ for $in in partialFilterExpression; exercised by integration tests.
extraHoursRequestSchema.index({ student: 1, academicTerm: 1 }, {
    unique: true,
    name: "one_unresolved_extra_hours_request_per_term",
    partialFilterExpression: { status: { $in: UNRESOLVED_EXTRA_HOURS_STATUSES } },
});
extraHoursRequestSchema.index({ academicTerm: 1, createdAt: -1, _id: -1 });

export default mongoose.model("ExtraHoursRequest", extraHoursRequestSchema);
