import mongoose from "mongoose";

/**
 * A normal student's saved interest in a future whole-schedule swap (Sprint 3).
 *
 * The group and course fields are snapshots used to narrow matching candidates and render
 * watch controls. A notification is sent only after swapWatchMatching.js revalidates both
 * students' live processed schedules, both group directions, published groups and the term
 * deadline. A stale snapshot can therefore miss a match, but can never authorize one.
 */

export const SWAP_WATCH_STATUSES = ["active", "cancelled"];

const groupSnapshotSchema = new mongoose.Schema(
    {
        scheduleGroup: { type: mongoose.Schema.Types.ObjectId, ref: "ScheduleGroup", required: true },
        groupNumber: { type: String, required: true, trim: true },
        major: { type: String, enum: ["CS", "DMET"], default: null },
        semester: { type: Number, required: true, min: 1, max: 10 },
    },
    { _id: false }
);

const swapWatchSchema = new mongoose.Schema(
    {
        watcher: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        watcherSchedule: { type: mongoose.Schema.Types.ObjectId, ref: "StudentSchedule", required: true },

        currentGroup: { type: groupSnapshotSchema, required: true },
        desiredGroups: { type: [groupSnapshotSchema], required: true },
        courseCodes: { type: [String], required: true },

        status: { type: String, enum: SWAP_WATCH_STATUSES, default: "active" },
        cancelledAt: { type: Date, default: null },
    },
    { timestamps: true }
);

swapWatchSchema.path("desiredGroups").validate(
    (groups) => Array.isArray(groups) && groups.length > 0,
    "Choose at least one group to watch for."
);

swapWatchSchema.path("desiredGroups").validate((groups) => {
    const ids = (groups ?? []).map((group) => group.scheduleGroup?.toString());
    return ids.every(Boolean) && new Set(ids).size === ids.length;
}, "The same watched group was chosen more than once.");

swapWatchSchema.path("courseCodes").validate(
    (codes) => Array.isArray(codes) && codes.length > 0,
    "A swap watch needs the courses in the student's processed schedule."
);

swapWatchSchema.pre("validate", function normalizeWatch(next) {
    if (Array.isArray(this.courseCodes)) {
        this.courseCodes = [...new Set(
            this.courseCodes
                .filter((code) => typeof code === "string")
                .map((code) => code.trim().toUpperCase())
                .filter(Boolean)
        )].sort();
    }

    const currentGroupId = this.currentGroup?.scheduleGroup?.toString();
    if (currentGroupId && this.desiredGroups?.some(
        (group) => group.scheduleGroup?.toString() === currentGroupId
    )) {
        this.invalidate("desiredGroups", "Your current group cannot also be a watched destination.");
    }

    if (this.status === "active") {
        this.cancelledAt = null;
    } else if (this.status === "cancelled" && !this.cancelledAt) {
        this.cancelledAt = new Date();
    }

    next();
});

// A watch may contain several desired groups, but a student has only one active watch for a
// term. Cancelled watches remain as history and never block a replacement.
swapWatchSchema.index(
    { watcher: 1, academicTerm: 1 },
    { unique: true, partialFilterExpression: { status: "active" }, name: "one_active_swap_watch_per_term" }
);

// Request-driven matching narrows by term, status and both group directions before loading
// live schedules. The final decision never relies on these snapshots alone.
swapWatchSchema.index({
    academicTerm: 1,
    status: 1,
    "desiredGroups.scheduleGroup": 1,
    "currentGroup.scheduleGroup": 1,
});
swapWatchSchema.index({ watcher: 1, createdAt: -1 });

const SwapWatch = mongoose.model("SwapWatch", swapWatchSchema);
export default SwapWatch;
