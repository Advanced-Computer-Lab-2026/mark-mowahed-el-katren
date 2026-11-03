import mongoose from "mongoose";
import { SETTLEMENT_OPTIONS } from "./ExtraHoursRequest.js";

export const FINANCIAL_RECORD_STATUSES = ["paid", "deferred", "cancelled", "refunded"];
const optionalReference = { type: String, trim: true, maxlength: 200, default: null };

const schema = new mongoose.Schema({
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    request: { type: mongoose.Schema.Types.ObjectId, ref: "ExtraHoursRequest", required: true, unique: true, immutable: true },
    academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true, immutable: true },
    amount: { type: Number, required: true, min: 0.01, immutable: true, validate: {
        validator: (amount) => Number.isFinite(amount) && Number.isSafeInteger(Math.round(amount * 100))
            && Math.abs(amount * 100 - Math.round(amount * 100)) < 0.000001,
        message: "Amount must be a positive EGP value with at most two decimal places.",
    } },
    currency: { type: String, required: true, enum: ["EGP"], default: "EGP", immutable: true },
    settlementOption: { type: String, required: true, enum: SETTLEMENT_OPTIONS, immutable: true },
    status: { type: String, required: true, enum: FINANCIAL_RECORD_STATUSES },
    paymentMethod: { type: String, required: true, enum: ["wallet", "gateway", "installment_ledger"] },
    transactionReference: optionalReference,
    deferredChargeReference: { ...optionalReference, immutable: true },
    installmentId: { type: mongoose.Schema.Types.ObjectId, default: null, immutable: true },
    installmentReference: { ...optionalReference, immutable: true },
    installmentDueDate: { type: Date, default: null, immutable: true },
    // Original confirmation date stays stable when an installment is paid later.
    recordedAt: { type: Date, required: true, immutable: true },
    paidAt: { type: Date, default: null },
    deferredAt: { type: Date, default: null, immutable: true },
    reversedAt: { type: Date, default: null },
    reversedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reversalReason: { type: String, trim: true, maxlength: 500, default: null },
    refundWalletTransaction: { type: mongoose.Schema.Types.ObjectId, ref: "WalletTransaction", default: null },
}, { timestamps: true, optimisticConcurrency: true });

schema.pre("validate", function () {
    const deferred = this.settlementOption === "deferred_installment";
    if (deferred) {
        if (!this.installmentId || !this.installmentReference || !this.installmentDueDate || !this.deferredAt || !this.deferredChargeReference) {
            this.invalidate("installmentId", "A deferred charge needs its real installment identity, reference, due date and confirmation date.");
        }
        if (this.paymentMethod !== "installment_ledger") this.invalidate("paymentMethod", "A deferred charge cannot also charge a wallet or gateway.");
    } else if (!["wallet", "gateway"].includes(this.paymentMethod) || this.deferredAt || this.deferredChargeReference || this.installmentId) {
        this.invalidate("settlementOption", "Pay Now records require wallet/gateway settlement and cannot include an installment charge.");
    }
    if (["paid", "refunded"].includes(this.status) && (!this.paidAt || !this.transactionReference)) {
        this.invalidate("paidAt", "A paid charge needs its successful payment date and transaction reference.");
    }
    if (["deferred", "cancelled"].includes(this.status) && (!deferred || this.paidAt || this.transactionReference)) {
        this.invalidate("status", "Only an unpaid installment charge may be deferred or cancelled.");
    }
    const originalDate = deferred ? this.deferredAt : this.paidAt;
    if (originalDate && this.recordedAt?.getTime() !== originalDate.getTime()) {
        this.invalidate("recordedAt", "The original record date must match the initial settlement confirmation.");
    }
    if (["refunded", "cancelled"].includes(this.status)) {
        if (!this.reversedAt || !this.reversedBy || !this.reversalReason) this.invalidate("reversalReason", "A reversal requires its actor, date and reason.");
        if (this.status === "refunded" && !this.refundWalletTransaction) this.invalidate("refundWalletTransaction", "A refund must reference its wallet credit.");
        if (this.status === "cancelled" && this.refundWalletTransaction) this.invalidate("refundWalletTransaction", "Cancelling an unpaid charge does not credit the wallet.");
    }
});

schema.index({ student: 1, recordedAt: -1, _id: -1 });
schema.index({ recordedAt: -1, _id: -1 });
schema.index({ status: 1, settlementOption: 1, recordedAt: -1, _id: -1 });
schema.index({ transactionReference: 1 }, { unique: true, partialFilterExpression: { transactionReference: { $type: "string" } } });
schema.index({ deferredChargeReference: 1 }, { unique: true, partialFilterExpression: { deferredChargeReference: { $type: "string" } } });
export default mongoose.model("ExtraHoursFinancialRecord", schema);
