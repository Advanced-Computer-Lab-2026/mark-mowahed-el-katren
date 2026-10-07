import mongoose from "mongoose";

export const SCHEDULING_PREFERENCE_TYPES = [
    "preferred_day",
    "avoided_day",
    "preferred_time_range",
    "avoided_time_range",
    "preferred_group",
    "desired_day_off",
];
export const SCHEDULING_DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

const preferenceItemSchema = new mongoose.Schema(
    {
        type: { type: String, enum: SCHEDULING_PREFERENCE_TYPES, required: true },
        priority: { type: Number, required: true, min: 1, validate: Number.isInteger },
        day: { type: String, enum: SCHEDULING_DAYS, default: null },
        startTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, default: null },
        endTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, default: null },
        groupNumber: { type: String, trim: true, maxlength: 50, default: null },
    },
    { _id: false }
);

const schedulingPreferenceSchema = new mongoose.Schema(
    {
        student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        preferences: { type: [preferenceItemSchema], default: [] },
        note: { type: String, trim: true, maxlength: 1000, default: "" },
        submittedAt: { type: Date, required: true, default: Date.now },
    },
    { timestamps: true }
);

schedulingPreferenceSchema.index({ student: 1, academicTerm: 1 }, { unique: true });
schedulingPreferenceSchema.index({ academicTerm: 1, "preferences.priority": 1 });

const SchedulingPreference = mongoose.model("SchedulingPreference", schedulingPreferenceSchema);
export default SchedulingPreference;
