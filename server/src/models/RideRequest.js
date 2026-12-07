import mongoose from "mongoose";
import { DATE_PATTERN, PICKUP_POINT_KEYS, RIDE_DIRECTIONS, TIME_PATTERN } from "./RideOffer.js";

/**
 * Carpooling (Sprint 3, Member 2): a student's "I need a ride" post for one journey on one day.
 *
 * Drivers who see it can invite the student onto one of their rides (a RideBooking with source
 * "driver_invitation"). It becomes "matched" when the student holds an approved seat for that day
 * and direction, by any route, and goes back to "open" if that seat is later lost.
 * Contract: docs/carpool-contract.md.
 */

export const RIDE_REQUEST_STATUSES = ["open", "matched", "cancelled"];

const rideRequestSchema = new mongoose.Schema(
    {
        passenger: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        rideDate: { type: String, required: true, match: [DATE_PATTERN, "Use a date in the form YYYY-MM-DD."] },
        direction: { type: String, enum: RIDE_DIRECTIONS, required: true },
        pickupPoint: { type: String, enum: PICKUP_POINT_KEYS, required: true },
        // The window the student can leave in (to campus) or be picked up in (from campus).
        earliestTime: { type: String, required: true, match: [TIME_PATTERN, "Use a time in the form HH:MM."] },
        latestTime: { type: String, required: true, match: [TIME_PATTERN, "Use a time in the form HH:MM."] },
        note: { type: String, trim: true, maxlength: 300, default: null },
        status: { type: String, enum: RIDE_REQUEST_STATUSES, default: "open" },
        matchedBooking: { type: mongoose.Schema.Types.ObjectId, ref: "RideBooking", default: null },
        cancelledAt: { type: Date, default: null },
        seriesId: { type: mongoose.Schema.Types.ObjectId, default: null },
        // Derived: false only once cancelled.
        active: { type: Boolean, default: true },
    },
    { timestamps: true }
);

rideRequestSchema.pre("validate", function checkWindow(next) {
    this.active = this.status !== "cancelled";
    if (TIME_PATTERN.test(this.earliestTime ?? "") && TIME_PATTERN.test(this.latestTime ?? "")
        && this.earliestTime > this.latestTime) {
        this.invalidate("latestTime", "The latest time must be the same as or after the earliest time.");
    }
    next();
});

// One open or matched post per student per day and direction.
rideRequestSchema.index(
    { passenger: 1, rideDate: 1, direction: 1 },
    { unique: true, partialFilterExpression: { active: true } }
);
rideRequestSchema.index({ rideDate: 1, direction: 1, pickupPoint: 1, status: 1 });
rideRequestSchema.index({ passenger: 1, rideDate: -1 });

const RideRequest = mongoose.model("RideRequest", rideRequestSchema);
export default RideRequest;
