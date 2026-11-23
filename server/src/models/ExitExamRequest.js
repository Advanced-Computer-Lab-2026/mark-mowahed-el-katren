import mongoose from "mongoose";

export const EXIT_EXAM_STATUSES = ["pending", "approved", "rejected"];

const exitExamRequestSchema = new mongoose.Schema(
    {
        student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true, index: true },
        advisor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true, index: true },
        course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true, immutable: true },
        courseCode: { type: String, required: true, trim: true, immutable: true },
        courseTitle: { type: String, required: true, trim: true, immutable: true },
        reason: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000, immutable: true },
        status: { type: String, required: true, enum: EXIT_EXAM_STATUSES, default: "pending", index: true },
        submittedAt: { type: Date, required: true, default: Date.now, immutable: true },
        decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        decidedAt: { type: Date, default: null },
        responseNote: { type: String, trim: true, maxlength: 1000, default: null },
    },
    { timestamps: true, optimisticConcurrency: true }
);

exitExamRequestSchema.pre("validate", function () {
    if (this.status === "pending") {
        if (this.decidedBy || this.decidedAt || this.responseNote) {
            this.invalidate("status", "A pending exit-exam request cannot already have a decision.");
        }
        return;
    }

    if (!this.decidedBy || !this.decidedAt || !this.responseNote?.trim()) {
        this.invalidate("responseNote", "An exit-exam decision requires a response note, decision date and Coordinator.");
    }
});

exitExamRequestSchema.index({ status: 1, submittedAt: -1, _id: -1 });
exitExamRequestSchema.index({ advisor: 1, submittedAt: -1, _id: -1 });
exitExamRequestSchema.index(
    { student: 1, course: 1 },
    {
        unique: true,
        name: "one_pending_exit_exam_request_per_course",
        partialFilterExpression: { status: "pending" },
    }
);

const ExitExamRequest = mongoose.model("ExitExamRequest", exitExamRequestSchema);
export default ExitExamRequest;
