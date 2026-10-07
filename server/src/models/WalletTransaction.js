import mongoose from "mongoose";

export const WALLET_TRANSACTION_TYPES = ["refund_credit", "payment_debit"];
export const WALLET_RELATED_ENTITY_TYPES = ["request", "payment"];

const walletTransactionSchema = new mongoose.Schema(
    {
        student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        type: { type: String, enum: WALLET_TRANSACTION_TYPES, required: true },
        amount: { type: Number, required: true, min: 0.01 },
        currency: { type: String, enum: ["EGP"], default: "EGP", required: true },
        transactionAt: { type: Date, required: true, default: Date.now },
        relatedEntityType: { type: String, enum: WALLET_RELATED_ENTITY_TYPES, required: true },
        relatedEntityId: { type: mongoose.Schema.Types.ObjectId, required: true },
        balanceAfter: { type: Number, required: true, min: 0 },
    },
    { timestamps: true }
);

walletTransactionSchema.index({ student: 1, transactionAt: -1, _id: -1 });

const WalletTransaction = mongoose.model("WalletTransaction", walletTransactionSchema);
export default WalletTransaction;
