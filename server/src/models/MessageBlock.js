import mongoose from "mongoose";

const messageBlockSchema = new mongoose.Schema(
    {
        blocker: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        blocked: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    },
    { timestamps: true }
);

messageBlockSchema.index({ blocker: 1, blocked: 1 }, { unique: true, name: "unique_message_block_pair" });
messageBlockSchema.index({ blocker: 1, createdAt: -1 });

const MessageBlock = mongoose.model("MessageBlock", messageBlockSchema);
export default MessageBlock;
