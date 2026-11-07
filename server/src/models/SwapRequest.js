import mongoose from "mongoose";

/**
 * A normal student's whole-schedule swap request (Reqs 35-39).
 *
 * One document per request. Member 4 owns this model; Member 1 (Reqs 38, 39) and
 * Member 5 (Req 36) read it. The agreed contract is in docs/swap-request-contract.md.
 *
 * The current group and schedule are copied onto the request at submission, because a
 * completed swap changes the live schedule and the history in Req 38 must still show
 * what was offered. The copies are for DISPLAY ONLY: every decision (Req 37) rechecks
 * the live StudentSchedule inside its transaction.
 *
 * "Expired" is never stored. A request still `open` after its term's swapDeadline reads
 * as expired through effectiveSwapStatus in utils/swapRequests.js, so no scheduled job
 * is needed and no two screens can disagree.
 */

export const SWAP_REQUEST_STATUSES = ["open", "completed", "withdrawn"];

// Why an open request was withdrawn. "student" is Req 39. "completed_other_swap" is set
// when the requester completes someone else's swap (Req 37), which changes their group
// and leaves their own request unfulfillable, so it is closed in the same transaction.
export const SWAP_WITHDRAWAL_REASONS = ["student", "completed_other_swap"];

/** A schedule group as it was when the request was made. Not a live reference. */
const groupSnapshotSchema = new mongoose.Schema(
    {
        scheduleGroup: { type: mongoose.Schema.Types.ObjectId, ref: "ScheduleGroup", required: true },
        groupNumber: { type: String, required: true, trim: true },
        major: { type: String, enum: ["CS", "DMET"], default: null },
        semester: { type: Number, required: true, min: 1, max: 10 },
    },
    { _id: false }
);

/**
 * One session of the requester's schedule at submission, for display in Reqs 36 and 38.
 * Deliberately carries no offering or slot IDs: nothing may use this copy to decide
 * anything, so there is nothing here to decide with.
 */
const sessionSnapshotSchema = new mongoose.Schema(
    {
        courseCode: { type: String, required: true, trim: true },
        courseName: { type: String, trim: true, default: null },
        type: { type: String, enum: ["lecture", "tutorial", "lab"], required: true },
        groupNumber: { type: String, required: true, trim: true },
        day: {
            type: String,
            enum: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"],
            required: true,
        },
        startTime: { type: String, required: true },
        endTime: { type: String, required: true },
        room: { type: String, trim: true, default: null },
        isBiweekly: { type: Boolean, default: false },
    },
    { _id: false }
);

const swapRequestSchema = new mongoose.Schema(
    {
        requester: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        requesterSchedule: { type: mongoose.Schema.Types.ObjectId, ref: "StudentSchedule", required: true },

        currentGroup: { type: groupSnapshotSchema, required: true },
        courseCodes: { type: [String], required: true },
        currentSessions: { type: [sessionSnapshotSchema], default: [] },
        desiredGroups: { type: [groupSnapshotSchema], required: true },

        status: { type: String, enum: SWAP_REQUEST_STATUSES, default: "open" },

        completedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        completedAt: { type: Date, default: null },
        completedIntoGroup: {
            type: new mongoose.Schema(
                {
                    scheduleGroup: { type: mongoose.Schema.Types.ObjectId, ref: "ScheduleGroup", required: true },
                    groupNumber: { type: String, required: true, trim: true },
                },
                { _id: false }
            ),
            default: null,
        },

        withdrawnAt: { type: Date, default: null },
        withdrawnReason: { type: String, enum: SWAP_WITHDRAWAL_REASONS, default: null },
    },
    { timestamps: true }
);

swapRequestSchema.path("desiredGroups").validate(
    (groups) => Array.isArray(groups) && groups.length > 0,
    "Choose at least one group you would like to move into."
);

swapRequestSchema.path("desiredGroups").validate((groups) => {
    const ids = (groups ?? []).map((group) => group.scheduleGroup?.toString());
    return new Set(ids).size === ids.length;
}, "The same group was chosen more than once.");

swapRequestSchema.path("courseCodes").validate(
    (codes) => Array.isArray(codes) && codes.length > 0,
    "A swap request needs the courses the student is registered in."
);

// Only one open request per student per term. A partial unique index enforces this in the
// database, so two submissions arriving at once cannot both succeed; completed and
// withdrawn requests are excluded and may accumulate as history.
swapRequestSchema.index(
    { requester: 1, academicTerm: 1 },
    { unique: true, partialFilterExpression: { status: "open" } }
);

// Req 36 looks up the open requests a student could complete, by term and desired group.
swapRequestSchema.index({ academicTerm: 1, status: 1 });
swapRequestSchema.index({ "desiredGroups.scheduleGroup": 1, status: 1 });

// Req 38 lists one student's own requests, newest first.
swapRequestSchema.index({ requester: 1, createdAt: -1 });

const SwapRequest = mongoose.model("SwapRequest", swapRequestSchema);
export default SwapRequest;
