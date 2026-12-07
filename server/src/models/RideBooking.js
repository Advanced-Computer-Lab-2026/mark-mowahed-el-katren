import mongoose from "mongoose";
import { DATE_PATTERN, RIDE_DIRECTIONS } from "./RideOffer.js";

/**
 * Carpooling (Sprint 3, Member 2): one passenger's seat on one ride.
 *
 * Two ways in:
 *  - source "passenger": the passenger asks for a seat (pending); the driver approves or rejects.
 *  - source "driver_invitation": a driver answers a passenger's "I need a ride" post by inviting
 *    them onto one of the driver's rides (invited); the passenger accepts or declines.
 * Either way, the seat is taken only when the booking becomes approved.
 *
 * `active` and `approvedKey` are derived from status on every save. Write bookings only through
 * save(), never updateOne/updateMany, or the two unique indexes below stop protecting anything.
 * Contract: docs/carpool-contract.md.
 */

export const BOOKING_STATUSES = ["pending", "invited", "approved", "rejected", "declined", "withdrawn", "cancelled"];
export const ACTIVE_BOOKING_STATUSES = ["pending", "invited", "approved"];
export const BOOKING_SOURCES = ["passenger", "driver_invitation"];
// Why a booking stopped being active, when it wasn't the driver's or passenger's own decision.
export const BOOKING_CLOSED_REASONS = ["passenger", "driver", "ride_cancelled", "matched_elsewhere", "request_cancelled"];

const rideBookingSchema = new mongoose.Schema(
    {
        ride: { type: mongoose.Schema.Types.ObjectId, ref: "RideOffer", required: true },
        driver: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        passenger: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        // Copied from the ride, so a passenger's bookings for one day and direction can be found
        // and limited without joining rides.
        rideDate: { type: String, required: true, match: DATE_PATTERN },
        direction: { type: String, enum: RIDE_DIRECTIONS, required: true },
        source: { type: String, enum: BOOKING_SOURCES, required: true },
        rideRequest: { type: mongoose.Schema.Types.ObjectId, ref: "RideRequest", default: null },
        // The passenger's note when asking, or the driver's note when inviting.
        message: { type: String, trim: true, maxlength: 300, default: null },
        status: { type: String, enum: BOOKING_STATUSES, required: true },
        decidedAt: { type: Date, default: null },
        closedAt: { type: Date, default: null },
        closedReason: { type: String, enum: BOOKING_CLOSED_REASONS, default: null },
        active: { type: Boolean, default: true },
        approvedKey: { type: String, default: undefined },
    },
    { timestamps: true }
);

rideBookingSchema.pre("validate", function deriveFlags(next) {
    this.active = ACTIVE_BOOKING_STATUSES.includes(this.status);
    this.approvedKey = this.status === "approved" ? `${this.rideDate}|${this.direction}` : undefined;
    if (this.passenger && this.driver && this.passenger.equals(this.driver)) {
        this.invalidate("passenger", "You cannot book a seat on your own ride.");
    }
    next();
});

// One active booking per passenger per ride.
rideBookingSchema.index({ ride: 1, passenger: 1 }, { unique: true, partialFilterExpression: { active: true } });
// One approved seat per passenger per day and direction, enforced by the database.
rideBookingSchema.index(
    { passenger: 1, approvedKey: 1 },
    { unique: true, partialFilterExpression: { approvedKey: { $type: "string" } } }
);
rideBookingSchema.index({ passenger: 1, rideDate: -1 });
rideBookingSchema.index({ ride: 1, status: 1 });
rideBookingSchema.index({ rideRequest: 1 });

const RideBooking = mongoose.model("RideBooking", rideBookingSchema);
export default RideBooking;
