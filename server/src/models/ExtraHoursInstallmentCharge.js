import mongoose from "mongoose";

// Shared extra-hours line-item ledger. services/extraHoursDeferred.js (Req 92) posts this
// alongside the financial record and request in the SAME transaction as activation.
const schema = new mongoose.Schema({
    financialRecord: { type: mongoose.Schema.Types.ObjectId, ref: "ExtraHoursFinancialRecord", required: true, unique: true, immutable: true },
    request: { type: mongoose.Schema.Types.ObjectId, ref: "ExtraHoursRequest", required: true, unique: true, immutable: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true, immutable: true },
    installmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Installment", required: true, immutable: true },
    reference: { type: String, required: true, trim: true, maxlength: 200, unique: true, immutable: true },
    amount: { type: Number, required: true, min: 0.01, immutable: true },
    currency: { type: String, enum: ["EGP"], required: true, default: "EGP", immutable: true },
    status: { type: String, enum: ["outstanding", "paid", "cancelled"], required: true, default: "outstanding" },
    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    cancellationReason: { type: String, trim: true, maxlength: 500, default: null },
}, { timestamps: true, optimisticConcurrency: true });
schema.index({ student: 1, installmentId: 1, status: 1 });
schema.pre("validate", function () {
    if (!Number.isSafeInteger(Math.round(this.amount * 100)) || Math.abs(this.amount * 100 - Math.round(this.amount * 100)) > 0.000001) this.invalidate("amount", "Charge must have at most two decimal places.");
    if (this.status === "cancelled" && (!this.cancelledAt || !this.cancelledBy || !this.cancellationReason)) this.invalidate("cancellationReason", "Cancellation requires an actor, date and reason.");
});
export default mongoose.model("ExtraHoursInstallmentCharge", schema);
