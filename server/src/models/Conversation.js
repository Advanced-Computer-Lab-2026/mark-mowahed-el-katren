import mongoose from "mongoose";

const participantSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        unreadCount: { type: Number, min: 0, default: 0 },
        lastReadAt: { type: Date, default: null },
        lastReadMessage: { type: mongoose.Schema.Types.ObjectId, ref: "AdvisingMessage", default: null },
    },
    { _id: false }
);

const conversationSchema = new mongoose.Schema(
    {
        participantLow: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        participantHigh: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        pairKey: { type: String, required: true, unique: true },
        participants: {
            type: [participantSchema],
            validate: { validator: (value) => value.length === 2, message: "A conversation has exactly two participants." },
        },
        lastMessage: { type: mongoose.Schema.Types.ObjectId, ref: "AdvisingMessage", default: null },
        lastMessageAt: { type: Date, default: null, index: true },
        lastMessagePreview: { type: String, trim: true, maxlength: 200, default: "" },
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, result) {
                delete result.__v;
                delete result.pairKey;
                delete result.participantLow;
                delete result.participantHigh;
                return result;
            },
        },
    }
);

conversationSchema.index({ participantLow: 1, lastMessageAt: -1 });
conversationSchema.index({ participantHigh: 1, lastMessageAt: -1 });

const Conversation = mongoose.model("Conversation", conversationSchema);
export default Conversation;
