import mongoose from "mongoose";

export const OVERRIDE_TYPES = ["capacity", "prerequisite", "time_conflict"];
export const OVERRIDE_STATUSES = ["pending", "approved", "rejected", "withdrawn"];

const overrideRequestSchema = new mongoose.Schema(
    {
        student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
        offering: { type: mongoose.Schema.Types.ObjectId, ref: "CourseOffering", default: null },
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        type: { type: String, enum: OVERRIDE_TYPES, required: true },
        status: { type: String, enum: OVERRIDE_STATUSES, default: "pending" },
        reason: { type: String, required: true, trim: true, maxlength: 1000 },
        advisor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        currentSlot: { type: mongoose.Schema.Types.ObjectId, default: null },
        replacementSlot: { type: mongoose.Schema.Types.ObjectId, default: null },
        resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        resolvedAt: { type: Date, default: null },
        responseNote: { type: String, default: null, trim: true, maxlength: 1000 },
    },
    { timestamps: true }
);

overrideRequestSchema.index({ student: 1, status: 1 });
overrideRequestSchema.index({ advisor: 1, status: 1 });

const OverrideRequest = mongoose.model("OverrideRequest", overrideRequestSchema);
export default OverrideRequest;
