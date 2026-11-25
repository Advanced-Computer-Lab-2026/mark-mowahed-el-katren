import mongoose from "mongoose";

export const REMOVAL_REQUEST_STATUSES = ["pending", "approved", "rejected"];

export const REMOVAL_REASON_CATEGORIES = [
    "first_makeup",
    "second_makeup",
    "deferral_over_157",
    "deferral_restricted_pair",
];

export const REMOVAL_REASON_LABELS = {
    first_makeup: "Incorrect mandatory designation (first makeup eligibility)",
    second_makeup: "Incorrect mandatory designation (second makeup eligibility)",
    deferral_over_157: "Deferral (completed more than 157 credit hours)",
    deferral_restricted_pair: "Deferral (restricted CS, Math or Physics course pair)",
};

const integerField = (min = 0) => ({
    type: Number,
    required: true,
    min,
    validate: Number.isInteger,
});

const eligibilitySnapshotSchema = new mongoose.Schema(
    {
        completedCreditHours: integerField(0),
        failedCoursesCount: integerField(0),
        unattendedCoursesCount: integerField(0),
        checkedAt: { type: Date, required: true },
    },
    { _id: false }
);

const mandatoryCourseRemovalRequestSchema = new mongoose.Schema(
    {
        student: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
            index: true,
        },
        advisor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
            index: true,
        },
        academicTerm: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AcademicTerm",
            required: true,
            immutable: true,
            index: true,
        },
        course: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Course",
            required: true,
            immutable: true,
            index: true,
        },
        studentIdNumber: {
            type: String,
            trim: true,
            default: null,
            immutable: true,
        },
        courseCode: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
            immutable: true,
        },
        courseTitle: {
            type: String,
            required: true,
            trim: true,
            immutable: true,
        },
        courseCreditHours: {
            ...integerField(1),
            immutable: true,
        },
        advisorName: {
            type: String,
            required: true,
            trim: true,
            immutable: true,
        },
        advisorEmail: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            immutable: true,
        },
        mandatoryBasis: {
            type: String,
            required: true,
            enum: ["failed", "unattended"],
            immutable: true,
        },
        reasonCategory: {
            type: String,
            required: true,
            enum: REMOVAL_REASON_CATEGORIES,
            immutable: true,
        },
        reason: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 1000,
            immutable: true,
        },
        eligibilitySnapshot: {
            type: eligibilitySnapshotSchema,
            required: true,
            immutable: true,
        },
        status: {
            type: String,
            required: true,
            enum: REMOVAL_REQUEST_STATUSES,
            default: "pending",
            index: true,
        },
        coordinatorDecision: {
            decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
            decision: { type: String, enum: ["approved", "rejected", null], default: null },
            responseNote: { type: String, trim: true, maxlength: 1000, default: null },
            decidedAt: { type: Date, default: null },
        },
    },
    { timestamps: true, optimisticConcurrency: true }
);

// Only one pending removal request may exist per student, course and term at a time.
// Rejected requests do not block submitting a fresh request later.
mandatoryCourseRemovalRequestSchema.index(
    { student: 1, course: 1, academicTerm: 1 },
    {
        unique: true,
        name: "one_pending_mandatory_removal_per_course_term",
        partialFilterExpression: { status: "pending" },
    }
);
mandatoryCourseRemovalRequestSchema.index({ status: 1, createdAt: -1, _id: -1 });
mandatoryCourseRemovalRequestSchema.index({ advisor: 1, createdAt: -1 });
mandatoryCourseRemovalRequestSchema.index({ createdAt: -1, _id: -1 });

const MandatoryCourseRemovalRequest = mongoose.model(
    "MandatoryCourseRemovalRequest",
    mandatoryCourseRemovalRequestSchema
);

export default MandatoryCourseRemovalRequest;
