import mongoose from "mongoose";

/**
 * Carpooling (Sprint 3, Member 2): a student driver's offer of seats for one journey on one day.
 *
 * Rides are per day, not weekly: a student's return time can change from one week to the next
 * (a quiz, a cancelled lecture), so every date is its own ride with its own seats and bookings.
 * "Repeat weekly" when offering only creates several of these at once, sharing a seriesId.
 * Morning and return journeys are separate rides (direction), so they are matched independently.
 *
 * seatsTaken counts approved bookings only. It is changed only inside a transaction, by a filtered
 * update that refuses to go past seatsTotal, so two approvals can never take the same last seat.
 * Contract: docs/carpool-contract.md.
 */

export const RIDE_DIRECTIONS = ["to_campus", "from_campus"];

// The fixed areas rides start from or go to. A ride's exact meeting place goes in meetingNote.
// Keys are stored; labels are shown. Add an area by appending to this list.
export const PICKUP_POINTS = [
    { key: "rehab", label: "Al Rehab" },
    { key: "madinaty", label: "Madinaty" },
    { key: "fifth_settlement", label: "Fifth Settlement" },
    { key: "new_cairo", label: "New Cairo (other areas)" },
    { key: "shorouk", label: "El Shorouk" },
    { key: "obour", label: "El Obour" },
    { key: "nasr_city", label: "Nasr City" },
    { key: "heliopolis", label: "Heliopolis" },
    { key: "mokattam", label: "Mokattam" },
    { key: "maadi", label: "Maadi" },
    { key: "zamalek", label: "Zamalek" },
    { key: "dokki_mohandessin", label: "Dokki and Mohandessin" },
    { key: "sheikh_zayed", label: "Sheikh Zayed" },
    { key: "october", label: "6th of October" },
];
export const PICKUP_POINT_KEYS = PICKUP_POINTS.map((point) => point.key);

export const RIDE_STATUSES = ["open", "cancelled"];
export const MAX_RIDE_SEATS = 6;

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const rideOfferSchema = new mongoose.Schema(
    {
        driver: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        // A calendar day in Cairo, YYYY-MM-DD. Stored as text so no timezone can move it.
        rideDate: { type: String, required: true, match: [DATE_PATTERN, "Use a date in the form YYYY-MM-DD."] },
        direction: { type: String, enum: RIDE_DIRECTIONS, required: true },
        pickupPoint: { type: String, enum: PICKUP_POINT_KEYS, required: true },
        departureTime: { type: String, required: true, match: [TIME_PATTERN, "Use a time in the form HH:MM."] },
        meetingNote: { type: String, trim: true, maxlength: 300, default: null },
        seatsTotal: { type: Number, required: true, min: 1, max: MAX_RIDE_SEATS, validate: Number.isInteger },
        seatsTaken: { type: Number, default: 0, min: 0, validate: Number.isInteger },
        status: { type: String, enum: RIDE_STATUSES, default: "open" },
        cancelledAt: { type: Date, default: null },
        cancellationReason: { type: String, trim: true, maxlength: 300, default: null },
        // Rides created together by "repeat weekly" share this id.
        seriesId: { type: mongoose.Schema.Types.ObjectId, default: null },
    },
    { timestamps: true }
);

rideOfferSchema.pre("validate", function checkSeats(next) {
    if (Number.isInteger(this.seatsTaken) && Number.isInteger(this.seatsTotal) && this.seatsTaken > this.seatsTotal) {
        this.invalidate("seatsTaken", "A ride cannot have more passengers than seats.");
    }
    next();
});

// A driver drives at most one ride per day and direction.
rideOfferSchema.index(
    { driver: 1, rideDate: 1, direction: 1 },
    { unique: true, partialFilterExpression: { status: "open" } }
);
rideOfferSchema.index({ rideDate: 1, direction: 1, pickupPoint: 1, status: 1 });
rideOfferSchema.index({ driver: 1, rideDate: -1 });

const RideOffer = mongoose.model("RideOffer", rideOfferSchema);
export default RideOffer;
