import mongoose from "mongoose";

const calendarOAuthStateSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        stateHash: { type: String, required: true, unique: true, index: true },
        expiresAt: { type: Date, required: true },
    },
    { timestamps: true }
);

calendarOAuthStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const CalendarOAuthState = mongoose.model("CalendarOAuthState", calendarOAuthStateSchema);
export default CalendarOAuthState;
