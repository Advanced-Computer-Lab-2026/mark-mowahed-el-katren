import mongoose from "mongoose";

const messageReportSchema = new mongoose.Schema(
    {
        reporter: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        reportedUser: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        message: { type: mongoose.Schema.Types.ObjectId, ref: "AdvisingMessage", required: true },
        conversation: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true },
        reason: { type: String, required: true, trim: true, maxlength: 1000 },
        status: { type: String, enum: ["pending", "reviewed", "dismissed"], default: "pending", index: true },
        reviewNote: { type: String, trim: true, maxlength: 1000, default: "" },
        reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        reviewedAt: { type: Date, default: null },
    },
    { timestamps: true }
);

messageReportSchema.index({ reporter: 1, message: 1 }, { unique: true, name: "one_report_per_user_and_message" });
messageReportSchema.index({ status: 1, createdAt: 1 });

const MessageReport = mongoose.model("MessageReport", messageReportSchema);
export default MessageReport;
