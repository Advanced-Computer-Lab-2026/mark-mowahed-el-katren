import mongoose from "mongoose";
import {
    DATE_PATTERN, MAX_RIDE_SEATS, PICKUP_POINTS, PICKUP_POINT_KEYS, RIDE_DIRECTIONS, TIME_PATTERN,
} from "../models/RideOffer.js";

/**
 * Carpooling (Sprint 3, Member 2): helpers shared by the carpool controller.
 * Dates are Cairo calendar days (YYYY-MM-DD) and times are Cairo wall-clock times (HH:MM).
 * Contract: docs/carpool-contract.md.
 */

export const DIRECTION_LABELS = { to_campus: "To campus", from_campus: "From campus" };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// A ride or post repeated weekly covers at most this many dates, and is at most this far ahead.
export const MAX_REPEAT_DATES = 16;
export const MAX_DAYS_AHEAD = 180;
const NOTE_LIMIT = 300;
const MAX_PAGE_SIZE = 100;

export function carpoolError(statusCode, message) {
    return Object.assign(new Error(message), { statusCode });
}

/** Today's date and the current time in Cairo, whatever the server's own timezone is. */
export function cairoNow(at = new Date()) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(at).map((part) => [part.type, part.value]));
    return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function toUtc(date) {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day));
}

function fromUtc(value) {
    return value.toISOString().slice(0, 10);
}

export function addDays(date, days) {
    const value = toUtc(date);
    value.setUTCDate(value.getUTCDate() + days);
    return fromUtc(value);
}

export function weekdayOf(date) {
    return WEEKDAYS[toUtc(date).getUTCDay()];
}

export function pickupLabel(key) {
    return PICKUP_POINTS.find((point) => point.key === key)?.label ?? key;
}

/** A journey has left once its date has passed, or it is today and its time has passed. */
export function hasDeparted(date, time, now = cairoNow()) {
    return date < now.date || (date === now.date && time <= now.time);
}

/** Mongo condition for journeys that have not left yet, on a date field and a time field. */
export function upcomingCondition(timeField, now = cairoNow()) {
    return { $or: [{ rideDate: { $gt: now.date } }, { rideDate: now.date, [timeField]: { $gt: now.time } }] };
}

/** "Sunday 2026-12-13, to campus, from Al Rehab, at 07:45": used in notifications. */
export function describeJourney({ rideDate, direction, pickupPoint }, time) {
    const place = direction === "to_campus" ? `from ${pickupLabel(pickupPoint)}` : `to ${pickupLabel(pickupPoint)}`;
    return `${weekdayOf(rideDate)} ${rideDate}, ${DIRECTION_LABELS[direction].toLowerCase()} ${place}${time ? `, at ${time}` : ""}`;
}

/* ---------- Reading request input ---------- */

export function readDate(value, label = "date") {
    if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
        throw carpoolError(400, `Choose a valid ${label} (YYYY-MM-DD).`);
    }
    if (fromUtc(toUtc(value)) !== value) throw carpoolError(400, `${value} is not a real calendar date.`);
    return value;
}

export function readTime(value, label = "time") {
    if (typeof value !== "string" || !TIME_PATTERN.test(value)) {
        throw carpoolError(400, `Choose a valid ${label} (HH:MM, 24-hour).`);
    }
    return value;
}

export function readDirection(value) {
    if (!RIDE_DIRECTIONS.includes(value)) throw carpoolError(400, "Choose whether the journey is to campus or from campus.");
    return value;
}

export function readPickupPoint(value) {
    if (!PICKUP_POINT_KEYS.includes(value)) throw carpoolError(400, "Choose one of the listed pickup areas.");
    return value;
}

export function readSeats(value) {
    if (!Number.isInteger(value) || value < 1 || value > MAX_RIDE_SEATS) {
        throw carpoolError(400, `Offer between 1 and ${MAX_RIDE_SEATS} seats.`);
    }
    return value;
}

export function readNote(value, label = "note") {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string" || value.trim().length > NOTE_LIMIT) {
        throw carpoolError(400, `The ${label} must be text of at most ${NOTE_LIMIT} characters.`);
    }
    return value.trim() || null;
}

export function readObjectId(value, label) {
    if (typeof value !== "string" || !mongoose.isValidObjectId(value)) throw carpoolError(400, `Choose a valid ${label}.`);
    return value;
}

/**
 * The dates one offer or post covers: the first date, plus the same weekday each following week
 * up to and including `until`, when given.
 */
export function readDates(firstValue, untilValue, now = cairoNow()) {
    const first = readDate(firstValue);
    const latestAllowed = addDays(now.date, MAX_DAYS_AHEAD);
    if (first > latestAllowed) throw carpoolError(400, `Rides can be planned at most ${MAX_DAYS_AHEAD} days ahead.`);
    if (untilValue === undefined || untilValue === null || untilValue === "") return [first];

    const until = readDate(untilValue, "repeat-until date");
    if (until < first) throw carpoolError(400, "The repeat-until date must be on or after the first date.");
    if (until > latestAllowed) throw carpoolError(400, `Rides can be planned at most ${MAX_DAYS_AHEAD} days ahead.`);
    const dates = [];
    for (let date = first; date <= until; date = addDays(date, 7)) dates.push(date);
    if (dates.length > MAX_REPEAT_DATES) {
        throw carpoolError(400, `Repeating weekly can cover at most ${MAX_REPEAT_DATES} dates at once.`);
    }
    return dates;
}

/** Optional list filters, validated: date, direction, pickupPoint, page, limit. */
export function readListQuery(query) {
    const scalar = (name) => {
        const value = query[name];
        if (value === undefined || value === "") return null;
        if (typeof value !== "string") throw carpoolError(400, "A filter value is not valid. Clear the filters and try again.");
        return value;
    };
    const number = (name, fallback, maximum) => {
        const value = scalar(name);
        if (value === null) return fallback;
        if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > maximum) {
            throw carpoolError(400, `${name === "page" ? "The page" : "The page size"} must be a whole number from 1 to ${maximum}.`);
        }
        return Number(value);
    };
    const date = scalar("date");
    const direction = scalar("direction");
    const pickupPoint = scalar("pickupPoint");
    const when = scalar("when") ?? "upcoming";
    if (!["upcoming", "past"].includes(when)) throw carpoolError(400, "Choose upcoming or past.");
    return {
        date: date === null ? null : readDate(date),
        direction: direction === null ? null : readDirection(direction),
        pickupPoint: pickupPoint === null ? null : readPickupPoint(pickupPoint),
        when,
        page: number("page", 1, 100000),
        limit: number("limit", 20, MAX_PAGE_SIZE),
    };
}

export function pagination(page, limit, total) {
    return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

/* ---------- Transactions ---------- */

function transactionsUnavailable(error) {
    return error?.code === 20 || error?.codeName === "IllegalOperation"
        || /Transaction numbers are only allowed|transactions are not supported/i.test(error?.message ?? "");
}

/**
 * Runs `work(session)` in one transaction and returns its result. MongoDB retries the whole
 * callback on a write conflict, so it must only read and write through the session.
 */
export async function inTransaction(work) {
    const session = await mongoose.startSession();
    try {
        let result;
        await session.withTransaction(async () => {
            result = await work(session);
        });
        return result;
    } catch (error) {
        if (transactionsUnavailable(error)) {
            throw carpoolError(503, "Carpooling changes need a database that supports transactions. Nothing was changed. Contact the system administrator.");
        }
        throw error;
    } finally {
        await session.endSession();
    }
}

/* ---------- What each person sees ---------- */

const idText = (value) => String(value?._id ?? value ?? "");
const sameId = (left, right) => Boolean(left) && Boolean(right) && idText(left) === idText(right);

// Emails are shown only between a driver and a passenger once the seat is approved.
function person(user, showEmail) {
    if (!user) return null;
    return { _id: user._id, fullName: user.fullName, ...(showEmail && { email: user.email }) };
}

function pickup(key) {
    return { key, label: pickupLabel(key) };
}

export function serializeBookingForDriver(booking) {
    return {
        _id: booking._id,
        status: booking.status,
        source: booking.source,
        message: booking.message,
        rideRequest: booking.rideRequest ?? null,
        passenger: person(booking.passenger, booking.status === "approved"),
        createdAt: booking.createdAt,
        decidedAt: booking.decidedAt,
        closedReason: booking.closedReason,
    };
}

/**
 * A ride as `viewer` sees it. `myBooking` is the viewer's own booking on it (or null); `bookings`
 * are all its bookings and are included only for the driver.
 */
export function serializeRide(ride, viewer, { myBooking = null, bookings = null, now = cairoNow() } = {}) {
    const isMine = sameId(ride.driver, viewer._id);
    return {
        _id: ride._id,
        rideDate: ride.rideDate,
        weekday: weekdayOf(ride.rideDate),
        direction: ride.direction,
        pickupPoint: pickup(ride.pickupPoint),
        departureTime: ride.departureTime,
        meetingNote: ride.meetingNote,
        seatsTotal: ride.seatsTotal,
        seatsTaken: ride.seatsTaken,
        seatsRemaining: ride.status === "open" ? Math.max(0, ride.seatsTotal - ride.seatsTaken) : 0,
        status: ride.status,
        departed: hasDeparted(ride.rideDate, ride.departureTime, now),
        cancellationReason: ride.cancellationReason,
        seriesId: ride.seriesId,
        isMine,
        driver: person(ride.driver, isMine || myBooking?.status === "approved"),
        myBooking: myBooking ? { _id: myBooking._id, status: myBooking.status, source: myBooking.source } : null,
        ...(isMine && bookings && { bookings: bookings.map(serializeBookingForDriver) }),
        createdAt: ride.createdAt,
    };
}

export function serializeBookingForPassenger(booking, viewer, now = cairoNow()) {
    return {
        _id: booking._id,
        status: booking.status,
        source: booking.source,
        message: booking.message,
        rideRequest: booking.rideRequest ?? null,
        createdAt: booking.createdAt,
        decidedAt: booking.decidedAt,
        closedReason: booking.closedReason,
        ride: booking.ride && typeof booking.ride === "object" && booking.ride.rideDate
            ? serializeRide(booking.ride, viewer, { myBooking: booking, now })
            : null,
    };
}

/**
 * A "need a ride" post as `viewer` sees it. The poster sees the invitations they received;
 * a driver browsing sees only their own invitation, if they sent one.
 */
export function serializeRequest(request, viewer, { invitations = null, myInvitation = null, now = cairoNow() } = {}) {
    const isMine = sameId(request.passenger, viewer._id);
    return {
        _id: request._id,
        rideDate: request.rideDate,
        weekday: weekdayOf(request.rideDate),
        direction: request.direction,
        pickupPoint: pickup(request.pickupPoint),
        earliestTime: request.earliestTime,
        latestTime: request.latestTime,
        note: request.note,
        status: request.status,
        departed: hasDeparted(request.rideDate, request.latestTime, now),
        matchedBooking: isMine ? request.matchedBooking : undefined,
        seriesId: request.seriesId,
        isMine,
        passenger: person(request.passenger, false),
        ...(isMine && invitations && {
            invitations: invitations.map((booking) => serializeBookingForPassenger(booking, viewer, now)),
        }),
        ...(!isMine && {
            myInvitation: myInvitation ? { _id: myInvitation._id, status: myInvitation.status, ride: myInvitation.ride } : null,
        }),
        createdAt: request.createdAt,
    };
}

export { sameId };
