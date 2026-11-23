import mongoose from "mongoose";

export const GRADUATION_PLAN_STATUSES = ["draft", "submitted", "accepted"];

const planEntrySchema = new mongoose.Schema(
    {
        course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
        canonicalCode: { type: String, required: true, trim: true },
        title: { type: String, required: true, trim: true },
        creditHours: { type: Number, required: true, min: 1, validate: Number.isInteger },
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        academicYear: { type: String, required: true, trim: true },
        season: { type: String, required: true, enum: ["Winter", "Spring", "Summer"] },
        termStartDate: { type: Date, required: true },
    },
    { _id: false }
);

const termAssessmentSchema = new mongoose.Schema(
    {
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        academicYear: { type: String, required: true },
        season: { type: String, required: true, enum: ["Winter", "Spring", "Summer"] },
        plannedCreditHours: { type: Number, required: true, min: 0, validate: Number.isInteger },
        allowedCreditHours: { type: Number, required: true, min: 0, max: 34, validate: Number.isInteger },
    },
    { _id: false }
);

const validationSnapshotSchema = new mongoose.Schema(
    {
        remainingCourseCodes: { type: [String], required: true },
        exitExamCourseCode: { type: String, default: null },
        termAssessments: { type: [termAssessmentSchema], required: true },
        verifiedAt: { type: Date, required: true },
    },
    { _id: false }
);

const decisionHistorySchema = new mongoose.Schema(
    {
        decision: { type: String, required: true, enum: ["accepted", "rejected"] },
        responseNote: { type: String, required: true, trim: true, maxlength: 1000 },
        decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        decidedAt: { type: Date, required: true },
        submittedAt: { type: Date, required: true },
    },
    { _id: true }
);

const graduationPlanSchema = new mongoose.Schema(
    {
        student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true, unique: true },
        advisor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true, index: true },
        status: { type: String, required: true, enum: GRADUATION_PLAN_STATUSES, default: "draft", index: true },
        entries: { type: [planEntrySchema], default: [] },
        exitExamRequest: { type: mongoose.Schema.Types.ObjectId, ref: "ExitExamRequest", default: null },
        submittedAt: { type: Date, default: null, index: true },
        acceptedAt: { type: Date, default: null },
        acceptedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        lastDecision: {
            decision: { type: String, enum: ["accepted", "rejected", null], default: null },
            responseNote: { type: String, trim: true, maxlength: 1000, default: null },
            decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
            decidedAt: { type: Date, default: null },
        },
        decisionHistory: { type: [decisionHistorySchema], default: [] },
        validationSnapshot: { type: validationSnapshotSchema, default: null },
    },
    { timestamps: true, optimisticConcurrency: true }
);

graduationPlanSchema.pre("validate", function () {
    const seenCourses = new Set();
    for (const [index, entry] of this.entries.entries()) {
        const courseId = String(entry.course);
        if (seenCourses.has(courseId)) {
            this.invalidate(`entries.${index}.course`, "A graduation plan cannot assign the same course twice.");
        }
        seenCourses.add(courseId);
    }

    if (this.status === "draft" && (this.submittedAt || this.acceptedAt || this.acceptedBy)) {
        this.invalidate("status", "A private draft cannot have an active submission or acceptance date.");
    }
    if (this.status === "submitted" && (!this.submittedAt || this.acceptedAt || this.acceptedBy)) {
        this.invalidate("status", "A submitted graduation plan requires its submission date and cannot already be accepted.");
    }
    if (this.status === "accepted" && (!this.submittedAt || !this.acceptedAt || !this.acceptedBy || !this.validationSnapshot)) {
        this.invalidate("status", "An accepted graduation plan requires its submission, decision and validation evidence.");
    }
});

graduationPlanSchema.index({ status: 1, submittedAt: -1, _id: -1 });
graduationPlanSchema.index({ advisor: 1, status: 1, updatedAt: -1, _id: -1 });

const GraduationPlan = mongoose.model("GraduationPlan", graduationPlanSchema);
export default GraduationPlan;
