import mongoose from "mongoose";

const passwordResetOTPSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        codeHash: {
            type: String,
            required: true,
            select: false,
        },
        expiresAt: {
            type: Date,
            required: true,
            index: { expires: 0 },
        },
        attemptsRemaining: {
            type: Number,
            default: 5,
            min: 0,
            max: 5,
        },
        consumedAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

passwordResetOTPSchema.index({ user: 1, createdAt: -1 });

const PasswordResetOTP = mongoose.model("PasswordResetOTP", passwordResetOTPSchema);
export default PasswordResetOTP;
