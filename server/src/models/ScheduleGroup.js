import mongoose from "mongoose";

/**
 * A ScheduleGroup is the standard schedule template a Coordinator builds for
 * normal students (Req 28/29, owner: Developer 3A) and assigns students to
 * (Req 30, owner: Developer 3B).
 *
 * One group = one term + major + semester + study-group number. Each entry picks,
 * for ONE published CourseOffering, which lecture / tutorial / lab slot the group
 * attends. Slots are referenced by the embedded slot subdocument `_id`
 * (offering.slots.id(slotId)), never by group number.
 */
export const SCHEDULE_GROUP_STATUSES = ["draft", "published"];

export const scheduleEntrySchema = new mongoose.Schema(
    {
        offering: { type: mongoose.Schema.Types.ObjectId, ref: "CourseOffering", required: true },
        lectureSlot: { type: mongoose.Schema.Types.ObjectId, default: null },
        tutorialSlot: { type: mongoose.Schema.Types.ObjectId, default: null },
        labSlot: { type: mongoose.Schema.Types.ObjectId, default: null },
    },
    { _id: false }
);

scheduleEntrySchema.pre("validate", function (next) {
    if (!this.lectureSlot && !this.tutorialSlot && !this.labSlot) {
        return next(new Error("A schedule entry must reference at least one lecture, tutorial or lab slot."));
    }
    return next();
});

const scheduleGroupSchema = new mongoose.Schema(
    {
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        major: { type: String, enum: ["CS", "DMET"], default: null },
        semester: { type: Number, required: true, min: 1, max: 10 },
        groupNumber: { type: String, required: true, trim: true },
        entries: { type: [scheduleEntrySchema], default: [] },
        status: { type: String, enum: SCHEDULE_GROUP_STATUSES, default: "draft" },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    },
    { timestamps: true }
);

scheduleGroupSchema.index({ academicTerm: 1, major: 1, semester: 1, groupNumber: 1 }, { unique: true });

const ScheduleGroup = mongoose.model("ScheduleGroup", scheduleGroupSchema);
export default ScheduleGroup;
