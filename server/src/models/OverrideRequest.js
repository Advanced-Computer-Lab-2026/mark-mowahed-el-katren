import mongoose from "mongoose";

export const OVERRIDE_TYPES = ["capacity", "prerequisite", "time_conflict"];
export const OVERRIDE_STATUSES = ["pending", "approved", "rejected", "withdrawn"];
export const SLOT_CHANGE_TYPES = ["lecture", "tutorial", "lab"];

const overrideRequestSchema = new mongoose.Schema(
    {
        student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
        offering: { type: mongoose.Schema.Types.ObjectId, ref: "CourseOffering", default: null },
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        requestKind: { type: String, enum: ["override", "slot_change"], default: "override", required: true, index: true },
        // `type` remains the legacy override category. Slot changes use `slotType` instead.
        type: { type: String, enum: OVERRIDE_TYPES, required: function () { return this.requestKind === "override"; } },
        slotType: { type: String, enum: SLOT_CHANGE_TYPES, default: null },
        status: { type: String, enum: OVERRIDE_STATUSES, default: "pending" },
        reason: { type: String, required: function () { return this.requestKind === "override"; }, trim: true, maxlength: 1000 },
        preferenceNote: { type: String, trim: true, maxlength: 1000, default: null },
        advisor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        currentSlot: { type: mongoose.Schema.Types.ObjectId, default: null },
        replacementSlot: { type: mongoose.Schema.Types.ObjectId, default: null },
        resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        resolvedAt: { type: Date, default: null },
        responseNote: { type: String, default: null, trim: true, maxlength: 1000 },
    },
    { timestamps: true }
);

overrideRequestSchema.pre("validate", function () {
    if (this.requestKind === "slot_change") {
        if (!this.slotType) this.invalidate("slotType", "A slot-change request needs a session type.");
        if (this.type !== undefined && this.type !== null) this.invalidate("type", "Slot changes use their own session type.");
    } else if (this.slotType || this.preferenceNote) {
        this.invalidate("slotType", "Only slot-change requests can include a session type or preference note.");
    }
});

overrideRequestSchema.index({ student: 1, status: 1 });
overrideRequestSchema.index({ advisor: 1, status: 1 });

const OverrideRequest = mongoose.model("OverrideRequest", overrideRequestSchema);
export default OverrideRequest;
