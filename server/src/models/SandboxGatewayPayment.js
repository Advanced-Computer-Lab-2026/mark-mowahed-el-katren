import mongoose from "mongoose";

/**
 * The built-in sandbox gateway's own books (services/paymentGateway.js). It stands in for a
 * third party, so it keeps its state apart from the university's records and the application
 * only reads it through the gateway. It has no field for a card number, CVV or password.
 */
export const SANDBOX_STATES = ["open", "captured", "declined", "cancelled", "refunded"];

const schema = new mongoose.Schema({
    // The payment attempt's ID, so repeating a request never opens a second checkout.
    idempotencyKey: { type: String, required: true, unique: true, immutable: true },
    reference: { type: String, required: true, unique: true, immutable: true },
    amount: { type: Number, required: true, min: 0.01, immutable: true },
    currency: { type: String, required: true, enum: ["EGP"], immutable: true },
    state: { type: String, required: true, enum: SANDBOX_STATES, default: "open" },
    transactionReference: { type: String, default: null },
    expiresAt: { type: Date, required: true, immutable: true },
}, { timestamps: true });

export default mongoose.model("SandboxGatewayPayment", schema);
