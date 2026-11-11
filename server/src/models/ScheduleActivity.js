import mongoose from "mongoose";

/**
 * Append-only history of schedule processing and reopening actions.
 *
 * Written by the action itself, inside the same transaction as the schedule change:
 *  - "reopened" by Req 82 (Member 3), with the required reason;
 *  - "processed" by Req 81 (Member 8), which should also increment
 *    StudentSchedule.processedVersion and record the new value here.
 * Read by Req 123 (Member 5) and filtered, searched and exported by Reqs 124-126 (Member 4).
 *
 * Staff and student details are copied at the time of the action, so the history still reads
 * correctly after a name, email or role changes. Entries are never edited or deleted.
 */
export const SCHEDULE_ACTIVITY_ACTIONS = ["processed", "reopened"];

const scheduleActivitySchema = new mongoose.Schema(
    {
        schedule: { type: mongoose.Schema.Types.ObjectId, ref: "StudentSchedule", required: true },
        student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        // The human student ID (e.g. "64-12345"), copied for search and export.
        studentId: { type: String, trim: true, default: null },
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        action: { type: String, enum: SCHEDULE_ACTIVITY_ACTIONS, required: true },
        // Which processed version the action concerns: the version created by processing, or
        // the version being reopened. Counts from 1.
        scheduleVersion: { type: Number, required: true, min: 1 },
        actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        actorName: { type: String, required: true, trim: true },
        actorEmail: { type: String, required: true, trim: true },
        actorRole: { type: String, required: true, trim: true },
        reason: { type: String, trim: true, maxlength: 1000, default: null },
        occurredAt: { type: Date, required: true, default: Date.now },
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

scheduleActivitySchema.pre("validate", function (next) {
    if (this.action === "reopened" && !this.reason) {
        return next(new Error("A reopening needs a reason."));
    }
    return next();
});

scheduleActivitySchema.index({ occurredAt: -1 });
scheduleActivitySchema.index({ student: 1, occurredAt: -1 });
scheduleActivitySchema.index({ action: 1, occurredAt: -1 });

const ScheduleActivity = mongoose.model("ScheduleActivity", scheduleActivitySchema);
export default ScheduleActivity;
