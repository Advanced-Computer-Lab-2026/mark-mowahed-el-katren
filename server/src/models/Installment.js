import mongoose from "mongoose";

export const INSTALLMENT_STATUSES = ["open", "paid", "cancelled"];

// A student's university installment for one academic term (Req 92). This is the parent that
// extra-hours deferred charges attach to: ExtraHoursInstallmentCharge.installmentId points here.
// Only the institution's billing process creates or settles these; no student route writes them.
const schema = new mongoose.Schema({
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true, immutable: true },
    sequence: { type: Number, required: true, min: 1, max: 12, immutable: true },
    reference: { type: String, required: true, trim: true, maxlength: 200, unique: true, immutable: true },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: INSTALLMENT_STATUSES, required: true, default: "open" },
}, { timestamps: true, optimisticConcurrency: true });
schema.index({ student: 1, academicTerm: 1, sequence: 1 }, { unique: true });
schema.index({ student: 1, academicTerm: 1, status: 1, dueDate: 1 });
export default mongoose.model("Installment", schema);
