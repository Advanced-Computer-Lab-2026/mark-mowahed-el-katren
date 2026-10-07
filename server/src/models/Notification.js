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

const Notification = mongoose.model("Notification", notificationSchema);
export default Notification;
