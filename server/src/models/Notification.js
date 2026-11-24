import mongoose from "mongoose";

// One notification document per recipient keeps read state scoped to each user.
const notificationSchema = new mongoose.Schema(
    {
        recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        type: { type: String, required: true, trim: true, maxlength: 80 },
        title: { type: String, required: true, trim: true, maxlength: 160 },
        message: { type: String, required: true, trim: true, maxlength: 2000 },
        relatedResource: { type: String, trim: true, maxlength: 80 },
        relatedResourceId: { type: mongoose.Schema.Types.ObjectId },
        sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        senderName: { type: String, trim: true, maxlength: 160, default: null },
        senderEmail: { type: String, trim: true, maxlength: 160, default: null },
        senderRole: { type: String, trim: true, maxlength: 80, default: null },
        emailPreviewUrl: { type: String, trim: true, default: null },
        // Optional idempotency key for scheduled reminders that may be scanned repeatedly.
        dedupeKey: { type: String, trim: true, maxlength: 300, default: undefined },
        isRead: { type: Boolean, default: false },
        readAt: { type: Date, default: null, index: true },
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, result) {
                delete result.__v;
                return result;
            },
        },
    }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true, name: "unique_notification_dedupe_key" });

const Notification = mongoose.model("Notification", notificationSchema);
export default Notification;
