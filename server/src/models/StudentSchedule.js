import mongoose from "mongoose";
import { scheduleEntrySchema } from "./ScheduleGroup.js";

export const SCHEDULE_TYPES = ["standard", "advising"];
export const STUDENT_SCHEDULE_STATUSES = ["draft", "ready_for_student_review", "processed"];

/**
 * A student's schedule for one academic term.
 *  - standard (normal students): created from a ScheduleGroup (Req 30), status "processed".
 *  - advising (advising students): built by an Advisor/Coordinator; "draft" ->
 *    "ready_for_student_review" -> "processed".
 * The registered courses are derived from `entries[].offering`.
 * An advising draft also lists the courses chosen so far in `selectedCourses` (Req 74).
 * Choosing a course reserves no seats; sessions and seats live in `entries` (Reqs 76, 77).
 */
// Ownership is stamped by the future settlement/activation writer, never inferred
// from a matching offering. The shared ScheduleGroup template remains unchanged.
const studentEntrySchema = scheduleEntrySchema.clone();
studentEntrySchema.add({ extraHoursRequest: { type: mongoose.Schema.Types.ObjectId, ref: "ExtraHoursRequest" } });

const bachelorProjectSchema = new mongoose.Schema(
    {
        season: { type: String, enum: ["Winter", "Spring"], required: true },
        addedAt: { type: Date, required: true, default: Date.now },
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    },
    { _id: false }
);

const studentScheduleSchema = new mongoose.Schema(
    {
        student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        scheduleType: { type: String, enum: SCHEDULE_TYPES, required: true },
        scheduleGroup: { type: mongoose.Schema.Types.ObjectId, ref: "ScheduleGroup", default: null },
        entries: { type: [studentEntrySchema], default: [] },
        selectedCourses: [{ type: mongoose.Schema.Types.ObjectId, ref: "CourseOffering" }],
        bachelorProject: { type: bachelorProjectSchema, default: null },
        status: { type: String, enum: STUDENT_SCHEDULE_STATUSES, default: "draft" },
        assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        assignedAt: { type: Date, default: null },
        readyForReviewAt: { type: Date, default: null },
        readyForReviewBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        // Req 81 (Member 8) increments this each time the schedule is processed; Req 82 records
        // the version it reopens. 0 means never processed through Req 81.
        processedVersion: { type: Number, default: 0, min: 0 },
        // Serializes slot-change request creation/withdrawal/decision against processing.
        slotChangeVersion: { type: Number, default: 0, min: 0 },
        // Req 82 (Member 3): the latest reopening. Every reopening is also in ScheduleActivity.
        reopenedAt: { type: Date, default: null },
        reopenedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        reopenReason: { type: String, trim: true, maxlength: 1000, default: null },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    },
    { timestamps: true }
);

studentScheduleSchema.index({ student: 1, academicTerm: 1 }, { unique: true });
studentScheduleSchema.index({ "entries.offering": 1, status: 1 });

const StudentSchedule = mongoose.model("StudentSchedule", studentScheduleSchema);
export default StudentSchedule;
