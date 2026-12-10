import mongoose from "mongoose";

export const MESSAGE_AUDIENCES = ["advising_students", "advisors", "advisor_students", "selected"];
// A reply goes only to the sender of the message it answers.
const ALL_AUDIENCES = [...MESSAGE_AUDIENCES, "reply", "direct"];

// Who a message reached, kept as it was when sent: names and emails can change later.
const deliverySchema = new mongoose.Schema(
    {
        recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        fullName: { type: String, trim: true, maxlength: 160 },
        email: { type: String, trim: true, maxlength: 160 },
        role: { type: String, trim: true, maxlength: 40 },
        studentType: { type: String, trim: true, maxlength: 20 },
        studentId: { type: String, trim: true, maxlength: 20 },
        notificationCreated: { type: Boolean, default: false },
        emailSent: { type: Boolean, default: false },
        emailPreviewUrl: { type: String, trim: true, default: null },
    },
    { _id: false }
);

// A message a coordinator, advisor or student writes, or anyone's reply to one. Each recipient also gets
// an ordinary notification and email, so their inbox works the same as for automatic ones.
const advisingMessageSchema = new mongoose.Schema(
    {
        sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        senderName: { type: String, trim: true, maxlength: 160 },
        senderEmail: { type: String, trim: true, maxlength: 160 },
        subject: { type: String, required: true, trim: true, maxlength: 160 },
        body: { type: String, required: true, trim: true, maxlength: 2000 },
        audience: { type: String, required: true, enum: ALL_AUDIENCES },
        replyTo: { type: mongoose.Schema.Types.ObjectId, ref: "AdvisingMessage", default: null },
        conversation: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", default: null, index: true },
        advisor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        advisorName: { type: String, trim: true, maxlength: 160, default: null },
        deliveries: { type: [deliverySchema], default: [] },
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

advisingMessageSchema.index({ createdAt: -1 });

const AdvisingMessage = mongoose.model("AdvisingMessage", advisingMessageSchema);
export default AdvisingMessage;
