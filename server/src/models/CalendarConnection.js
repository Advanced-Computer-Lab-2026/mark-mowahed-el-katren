import mongoose from "mongoose";

const encryptedTokenSchema = new mongoose.Schema(
    {
        ciphertext: { type: String, required: true },
        iv: { type: String, required: true },
        authTag: { type: String, required: true },
    },
    { _id: false }
);

const synchronizedEventSchema = new mongoose.Schema(
    {
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        schedule: { type: mongoose.Schema.Types.ObjectId, ref: "StudentSchedule", required: true },
        eventKey: { type: String, required: true, maxlength: 300 },
        providerEventId: { type: String, required: true, maxlength: 1024 },
    },
    { _id: false }
);

const syncSummarySchema = new mongoose.Schema(
    {
        created: { type: Number, required: true, min: 0 },
        updated: { type: Number, required: true, min: 0 },
        deleted: { type: Number, required: true, min: 0 },
        total: { type: Number, required: true, min: 0 },
    },
    { _id: false }
);

const calendarConnectionSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
        provider: { type: String, enum: ["google"], required: true, default: "google" },
        refreshToken: { type: encryptedTokenSchema, default: undefined, select: false },
        isConnected: { type: Boolean, required: true, default: true },
        grantedScopes: { type: [String], default: [] },
        calendarId: { type: String, required: true, trim: true, maxlength: 1024 },
        calendarName: { type: String, required: true, trim: true, maxlength: 160, default: "GUC Schedule" },
        connectedAt: { type: Date, required: true, default: Date.now },
        needsReconnect: { type: Boolean, required: true, default: false },
        lastSyncedAt: { type: Date, default: null },
        lastSyncedSchedule: { type: mongoose.Schema.Types.ObjectId, ref: "StudentSchedule", default: null },
        lastSyncedTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", default: null },
        lastSyncSummary: { type: syncSummarySchema, default: null },
        lastSyncError: { type: String, trim: true, maxlength: 500, default: null },
        synchronizedEvents: { type: [synchronizedEventSchema], default: [] },
        syncLockUntil: { type: Date, default: null },
    },
    {
        timestamps: true,
        toJSON: {
            transform(_doc, result) {
                delete result.refreshToken;
                delete result.__v;
                return result;
            },
        },
    }
);

const CalendarConnection = mongoose.model("CalendarConnection", calendarConnectionSchema);
export default CalendarConnection;
