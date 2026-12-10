import mongoose from "mongoose";
import RideBooking from "../models/RideBooking.js";
import RideOffer, { PICKUP_POINTS, RIDE_DIRECTIONS } from "../models/RideOffer.js";
import RideRequest from "../models/RideRequest.js";
import User from "../models/User.js";
import {
    DIRECTION_LABELS, cairoNow, carpoolError, describeJourney, hasDeparted, inTransaction, pagination,
    readDates, readDirection, readListQuery, readNote, readObjectId, readPickupPoint, readSeats, readTime,
    sameId, serializeBookingForPassenger, serializeRequest, serializeRide, upcomingCondition,
} from "../services/carpool.js";
import { notifyUser } from "../utils/notifyUser.js";

/**
 * Carpooling (Sprint 3, Member 2): ride offers, seat bookings, driver approval, "I need a ride"
 * posts and driver invitations. Students only (the router enforces it). Member 8 builds the
 * class-time matching and the student screens on top of these endpoints.
 * Contract: docs/carpool-contract.md.
 */

const DRIVER_FIELDS = "fullName email";

function respond(handler) {
    return async (req, res, next) => {
        try {
            await handler(req, res);
        } catch (error) {
            if (error?.code === 11000) {
                return next(carpoolError(409, "That conflicts with a ride or booking that already exists. Reload and try again."));
            }
            return next(error);
        }
    };
}

/** Sends one notification after the change is saved. Never throws; returns true if delivery failed. */
async function notify(user, sender, { type, title, message, relatedResource, relatedResourceId }) {
    if (!user) return false;
    const result = await notifyUser(user, { type, title, message, sender, relatedResource, relatedResourceId });
    return !result.notificationCreated || !result.emailSent;
}

async function notifyAll(jobs) {
    const failures = await Promise.all(jobs);
    return failures.some(Boolean);
}

function requireBody(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw carpoolError(400, "The request could not be read.");
    return body;
}

/* ================================================================== */
/* Reference data                                                      */
/* ================================================================== */

export const listPickupPoints = respond(async (req, res) => {
    res.json({
        pickupPoints: PICKUP_POINTS,
        directions: RIDE_DIRECTIONS.map((key) => ({ key, label: DIRECTION_LABELS[key] })),
    });
});

/* ================================================================== */
/* Ride offers                                                         */
/* ================================================================== */

export const createRides = respond(async (req, res) => {
    const body = requireBody(req.body);
    const now = cairoNow();
    const dates = readDates(body.rideDate, body.repeatWeeklyUntil, now);
    const direction = readDirection(body.direction);
    const pickupPoint = readPickupPoint(body.pickupPoint);
    const departureTime = readTime(body.departureTime, "departure time");
    const seatsTotal = readSeats(body.seatsTotal);
    const meetingNote = readNote(body.meetingNote, "meeting note");
    if (hasDeparted(dates[0], departureTime, now)) {
        throw carpoolError(400, "That departure time has already passed. Choose a later date or time.");
    }

    const seriesId = dates.length > 1 ? new mongoose.Types.ObjectId() : null;
    const rides = await inTransaction(async (session) => {
        const clashes = await RideOffer.find({ driver: req.user._id, direction, rideDate: { $in: dates }, status: "open" })
            .select("rideDate").session(session);
        if (clashes.length) {
            const list = clashes.map((ride) => ride.rideDate).sort().join(", ");
            throw carpoolError(409, `You already offer a ${DIRECTION_LABELS[direction].toLowerCase()} ride on ${list}. Cancel it first or leave that date out.`);
        }
        const seats = await RideBooking.find({ passenger: req.user._id, direction, rideDate: { $in: dates }, status: "approved" })
            .select("rideDate").session(session);
        if (seats.length) {
            const list = seats.map((booking) => booking.rideDate).sort().join(", ");
            throw carpoolError(409, `You already have a seat in someone else's ${DIRECTION_LABELS[direction].toLowerCase()} ride on ${list}. Withdraw from it first or leave that date out.`);
        }
        return RideOffer.insertMany(dates.map((rideDate) => ({
            driver: req.user._id, rideDate, direction, pickupPoint, departureTime, seatsTotal, meetingNote, seriesId,
        })), { session });
    });

    const driver = { _id: req.user._id, fullName: req.user.fullName, email: req.user.email };
    res.status(201).json({
        message: rides.length === 1 ? "Ride offered." : `${rides.length} weekly rides offered.`,
        rides: rides.map((ride) => serializeRide({ ...ride.toObject(), driver }, req.user, { now })),
    });
});

export const listRides = respond(async (req, res) => {
    const { date, direction, pickupPoint, page, limit } = readListQuery(req.query);
    const now = cairoNow();
    // Open rides by other drivers that still have a seat and have not left yet.
    const filter = {
        status: "open",
        driver: { $ne: req.user._id },
        $expr: { $lt: ["$seatsTaken", "$seatsTotal"] },
        $and: [upcomingCondition("departureTime", now), ...(date ? [{ rideDate: date }] : [])],
        ...(direction && { direction }),
        ...(pickupPoint && { pickupPoint }),
    };
    const [rides, total] = await Promise.all([
        RideOffer.find(filter).populate("driver", DRIVER_FIELDS)
            .sort({ rideDate: 1, departureTime: 1, _id: 1 }).skip((page - 1) * limit).limit(limit),
        RideOffer.countDocuments(filter),
    ]);
    const mine = await RideBooking.find({ passenger: req.user._id, ride: { $in: rides.map((ride) => ride._id) }, active: true });
    const byRide = new Map(mine.map((booking) => [String(booking.ride), booking]));
    res.json({
        rides: rides.map((ride) => serializeRide(ride, req.user, { myBooking: byRide.get(String(ride._id)) ?? null, now })),
        pagination: pagination(page, limit, total),
    });
});

export const listMyRides = respond(async (req, res) => {
    const { when, page, limit } = readListQuery(req.query);
    const now = cairoNow();
    const filter = { driver: req.user._id, rideDate: when === "upcoming" ? { $gte: now.date } : { $lt: now.date } };
    const order = when === "upcoming" ? 1 : -1;
    const [rides, total] = await Promise.all([
        RideOffer.find(filter).populate("driver", DRIVER_FIELDS)
            .sort({ rideDate: order, departureTime: order, _id: order }).skip((page - 1) * limit).limit(limit),
        RideOffer.countDocuments(filter),
    ]);
    const bookings = await RideBooking.find({ ride: { $in: rides.map((ride) => ride._id) } })
        .populate("passenger", DRIVER_FIELDS).sort({ createdAt: 1 });
    res.json({
        rides: rides.map((ride) => serializeRide(ride, req.user, {
            bookings: bookings.filter((booking) => String(booking.ride) === String(ride._id)), now,
        })),
        pagination: pagination(page, limit, total),
    });
});

export const getRide = respond(async (req, res) => {
    const rideId = readObjectId(req.params.id, "ride");
    const ride = await RideOffer.findById(rideId).populate("driver", DRIVER_FIELDS);
    if (!ride) throw carpoolError(404, "Ride not found.");
    const isMine = sameId(ride.driver, req.user._id);
    const [myBooking, bookings] = await Promise.all([
        RideBooking.findOne({ ride: ride._id, passenger: req.user._id }).sort({ active: -1, createdAt: -1 }),
        isMine ? RideBooking.find({ ride: ride._id }).populate("passenger", DRIVER_FIELDS).sort({ createdAt: 1 }) : null,
    ]);
    // Someone else's cancelled ride stays visible only to people who were booked on it.
    if (!isMine && ride.status !== "open" && !myBooking) throw carpoolError(404, "Ride not found.");
    res.json({ ride: serializeRide(ride, req.user, { myBooking, bookings }) });
});

export const cancelRide = respond(async (req, res) => {
    const rideId = readObjectId(req.params.id, "ride");
    const reason = readNote(req.body?.reason, "reason");
    const now = cairoNow();
    const outcome = await inTransaction(async (session) => {
        const ride = await RideOffer.findOne({ _id: rideId, driver: req.user._id }).session(session);
        if (!ride) throw carpoolError(404, "Ride not found.");
        if (ride.status === "cancelled") throw carpoolError(409, "This ride is already cancelled.");
        if (hasDeparted(ride.rideDate, ride.departureTime, now)) throw carpoolError(409, "This ride has already left, so it can't be cancelled.");

        const bookings = await RideBooking.find({ ride: ride._id, active: true }).session(session);
        const lostSeats = bookings.filter((booking) => booking.status === "approved").map((booking) => booking._id);
        for (const booking of bookings) {
            booking.status = "cancelled";
            booking.closedReason = "ride_cancelled";
            booking.closedAt = new Date();
            await booking.save({ session });
        }
        await reopenRequestsFor(lostSeats, session);
        ride.status = "cancelled";
        ride.cancelledAt = new Date();
        ride.cancellationReason = reason;
        ride.seatsTaken = 0;
        await ride.save({ session });
        return { ride, passengers: bookings.map((booking) => booking.passenger) };
    });

    const passengers = await User.find({ _id: { $in: outcome.passengers } });
    const journey = describeJourney(outcome.ride, outcome.ride.departureTime);
    const notificationWarning = await notifyAll(passengers.map((passenger) => notify(passenger, req.user, {
        type: "carpool_ride_cancelled",
        title: "A carpool ride was cancelled",
        message: `${req.user.fullName} cancelled the ride ${journey}.${reason ? ` Reason: ${reason}` : ""} Your booking on it is closed.`,
        relatedResource: "carpool_ride", relatedResourceId: outcome.ride._id,
    })));
    res.json({ message: "Ride cancelled.", notificationWarning, ride: serializeRide({ ...outcome.ride.toObject(), driver: req.user }, req.user, { now }) });
});

/* ================================================================== */
/* Bookings                                                            */
/* ================================================================== */

/** Approved seats are the ones a post was matched by: when a seat is lost, its post reopens. */
async function reopenRequestsFor(bookingIds, session) {
    if (!bookingIds.length) return;
    const requests = await RideRequest.find({ matchedBooking: { $in: bookingIds }, status: "matched" }).session(session);
    for (const request of requests) {
        request.status = "open";
        request.matchedBooking = null;
        await request.save({ session });
    }
}

async function loadParty(id, userId, session) {
    const booking = await RideBooking.findById(id).session(session);
    if (!booking || (!sameId(booking.passenger, userId) && !sameId(booking.driver, userId))) {
        throw carpoolError(404, "Booking not found.");
    }
    return booking;
}

/**
 * Makes a booking approved: takes one seat and closes the passenger's other attempts for that day
 * and direction. One transaction: the seat count is raised by a filtered update that fails once the
 * ride is full, and the database allows one approved seat per passenger per day and direction.
 */
async function approve(bookingId, viewer, { as, expected }) {
    const now = cairoNow();
    return inTransaction(async (session) => {
        const booking = await loadParty(bookingId, viewer._id, session);
        const isDriver = sameId(booking.driver, viewer._id);
        if (as === "driver" && !isDriver) throw carpoolError(403, "Only the driver can approve or reject a seat request.");
        if (as === "passenger" && isDriver) throw carpoolError(403, "Only the invited student can accept an invitation.");
        if (booking.status !== expected) {
            throw carpoolError(409, `This ${expected === "invited" ? "invitation" : "request"} is no longer waiting for a decision. Reload to see its current status.`);
        }
        const ride = await RideOffer.findById(booking.ride).session(session);
        if (!ride || ride.status !== "open") throw carpoolError(409, "This ride was cancelled.");
        if (hasDeparted(ride.rideDate, ride.departureTime, now)) throw carpoolError(409, "This ride has already left.");
        const passengerDrives = await RideOffer.exists({
            driver: booking.passenger, rideDate: ride.rideDate, direction: ride.direction, status: "open",
        }).session(session);
        if (passengerDrives) throw carpoolError(409, "This student is driving their own ride at that time, so they can't take a seat.");

        const taken = await RideOffer.updateOne(
            { _id: ride._id, status: "open", $expr: { $lt: ["$seatsTaken", "$seatsTotal"] } },
            { $inc: { seatsTaken: 1 } },
            { session }
        );
        if (taken.modifiedCount !== 1) throw carpoolError(409, "No seats are left on this ride.");

        booking.status = "approved";
        booking.decidedAt = new Date();
        try {
            await booking.save({ session });
        } catch (error) {
            if (error?.code === 11000) {
                throw carpoolError(409, "This student already has a seat in another ride on that day and direction.");
            }
            throw error;
        }

        const others = await RideBooking.find({
            passenger: booking.passenger, rideDate: booking.rideDate, direction: booking.direction,
            active: true, _id: { $ne: booking._id },
        }).session(session);
        for (const other of others) {
            other.status = "withdrawn";
            other.closedReason = "matched_elsewhere";
            other.closedAt = new Date();
            await other.save({ session });
        }
        const post = await RideRequest.findOne({
            passenger: booking.passenger, rideDate: booking.rideDate, direction: booking.direction, status: "open",
        }).session(session);
        if (post) {
            post.status = "matched";
            post.matchedBooking = booking._id;
            await post.save({ session });
        }
        ride.seatsTaken += 1;
        return { booking, ride };
    });
}

async function partiesOf(booking) {
    const [driver, passenger] = await Promise.all([User.findById(booking.driver), User.findById(booking.passenger)]);
    return { driver, passenger };
}

export const requestSeat = respond(async (req, res) => {
    const rideId = readObjectId(req.params.id, "ride");
    const message = readNote(req.body?.message, "message");
    const now = cairoNow();
    const ride = await RideOffer.findById(rideId).populate("driver", DRIVER_FIELDS);
    if (!ride || ride.status !== "open") throw carpoolError(404, "This ride is not available.");
    if (sameId(ride.driver, req.user._id)) throw carpoolError(400, "You cannot book a seat on your own ride.");
    if (hasDeparted(ride.rideDate, ride.departureTime, now)) throw carpoolError(409, "This ride has already left.");
    if (ride.seatsTaken >= ride.seatsTotal) throw carpoolError(409, "This ride is full.");
    const [drives, seated] = await Promise.all([
        RideOffer.exists({ driver: req.user._id, rideDate: ride.rideDate, direction: ride.direction, status: "open" }),
        RideBooking.exists({ passenger: req.user._id, rideDate: ride.rideDate, direction: ride.direction, status: "approved" }),
    ]);
    if (drives) throw carpoolError(409, "You are driving your own ride at that time.");
    if (seated) throw carpoolError(409, "You already have a seat in a ride on that day and direction.");

    let booking;
    try {
        booking = await RideBooking.create({
            ride: ride._id, driver: ride.driver._id, passenger: req.user._id, rideDate: ride.rideDate,
            direction: ride.direction, source: "passenger", message, status: "pending",
        });
    } catch (error) {
        if (error?.code === 11000) throw carpoolError(409, "You already have a request or invitation for this ride.");
        throw error;
    }
    const notificationWarning = await notify(ride.driver, req.user, {
        type: "carpool_booking_requested",
        title: "New carpool seat request",
        message: `${req.user.fullName} asked for a seat on your ride ${describeJourney(ride, ride.departureTime)}.${message ? ` Note: ${message}` : ""}`,
        relatedResource: "carpool_ride", relatedResourceId: ride._id,
    });
    booking.ride = ride;
    res.status(201).json({ message: "Seat requested. The driver will approve or reject it.", notificationWarning, booking: serializeBookingForPassenger(booking, req.user, now) });
});

export const listMyBookings = respond(async (req, res) => {
    const { when, page, limit } = readListQuery(req.query);
    const now = cairoNow();
    const filter = { passenger: req.user._id, rideDate: when === "upcoming" ? { $gte: now.date } : { $lt: now.date } };
    const order = when === "upcoming" ? 1 : -1;
    const [bookings, total] = await Promise.all([
        RideBooking.find(filter)
            .populate({ path: "ride", populate: { path: "driver", select: DRIVER_FIELDS } })
            .sort({ rideDate: order, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
        RideBooking.countDocuments(filter),
    ]);
    res.json({
        bookings: bookings.map((booking) => serializeBookingForPassenger(booking, req.user, now)),
        pagination: pagination(page, limit, total),
    });
});

export const decideBooking = respond(async (req, res) => {
    const bookingId = readObjectId(req.params.id, "booking");
    const action = req.body?.action;
    if (!["approve", "reject"].includes(action)) throw carpoolError(400, "Choose approve or reject.");

    if (action === "approve") {
        const { booking, ride } = await approve(bookingId, req.user, { as: "driver", expected: "pending" });
        const { passenger } = await partiesOf(booking);
        const notificationWarning = await notify(passenger, req.user, {
            type: "carpool_booking_approved",
            title: "Your carpool seat was approved",
            message: `${req.user.fullName} approved your seat on the ride ${describeJourney(ride, ride.departureTime)}. Contact the driver at ${req.user.email}.`,
            relatedResource: "carpool_ride", relatedResourceId: ride._id,
        });
        return res.json({ message: "Seat approved.", notificationWarning, booking: { _id: booking._id, status: booking.status }, seatsRemaining: ride.seatsTotal - ride.seatsTaken });
    }

    const booking = await inTransaction(async (session) => {
        const found = await loadParty(bookingId, req.user._id, session);
        if (!sameId(found.driver, req.user._id)) throw carpoolError(403, "Only the driver can approve or reject a seat request.");
        if (found.status !== "pending") throw carpoolError(409, "This request is no longer waiting for a decision. Reload to see its current status.");
        found.status = "rejected";
        found.decidedAt = new Date();
        found.closedReason = "driver";
        found.closedAt = new Date();
        await found.save({ session });
        return found;
    });
    const ride = await RideOffer.findById(booking.ride);
    const { passenger } = await partiesOf(booking);
    const notificationWarning = await notify(passenger, req.user, {
        type: "carpool_booking_rejected",
        title: "Your carpool seat request was declined",
        message: `${req.user.fullName} could not take you on the ride ${describeJourney(ride, ride.departureTime)}.`,
        relatedResource: "carpool_ride", relatedResourceId: ride._id,
    });
    res.json({ message: "Seat request rejected.", notificationWarning, booking: { _id: booking._id, status: booking.status } });
});

export const acceptInvitation = respond(async (req, res) => {
    const bookingId = readObjectId(req.params.id, "invitation");
    const { booking, ride } = await approve(bookingId, req.user, { as: "passenger", expected: "invited" });
    const { driver } = await partiesOf(booking);
    const notificationWarning = await notify(driver, req.user, {
        type: "carpool_invitation_accepted",
        title: "Your carpool invitation was accepted",
        message: `${req.user.fullName} accepted a seat on your ride ${describeJourney(ride, ride.departureTime)}. Contact them at ${req.user.email}.`,
        relatedResource: "carpool_ride", relatedResourceId: ride._id,
    });
    res.json({ message: "Invitation accepted. You have a seat on this ride.", notificationWarning, booking: { _id: booking._id, status: booking.status } });
});

export const declineInvitation = respond(async (req, res) => {
    const bookingId = readObjectId(req.params.id, "invitation");
    const booking = await inTransaction(async (session) => {
        const found = await loadParty(bookingId, req.user._id, session);
        if (!sameId(found.passenger, req.user._id)) throw carpoolError(403, "Only the invited student can decline an invitation.");
        if (found.status !== "invited") throw carpoolError(409, "This invitation is no longer waiting for an answer. Reload to see its current status.");
        found.status = "declined";
        found.decidedAt = new Date();
        found.closedReason = "passenger";
        found.closedAt = new Date();
        await found.save({ session });
        return found;
    });
    const ride = await RideOffer.findById(booking.ride);
    const { driver } = await partiesOf(booking);
    const notificationWarning = await notify(driver, req.user, {
        type: "carpool_invitation_declined",
        title: "Your carpool invitation was declined",
        message: `${req.user.fullName} declined your invitation to the ride ${describeJourney(ride, ride.departureTime)}.`,
        relatedResource: "carpool_ride", relatedResourceId: ride._id,
    });
    res.json({ message: "Invitation declined.", notificationWarning, booking: { _id: booking._id, status: booking.status } });
});

/**
 * The passenger leaves a pending request or an approved seat (which frees the seat), or the driver
 * takes back an invitation that hasn't been answered.
 */
export const withdrawBooking = respond(async (req, res) => {
    const bookingId = readObjectId(req.params.id, "booking");
    const now = cairoNow();
    const outcome = await inTransaction(async (session) => {
        const booking = await loadParty(bookingId, req.user._id, session);
        const byDriver = sameId(booking.driver, req.user._id);
        const allowed = byDriver ? ["invited"] : ["pending", "approved"];
        if (!allowed.includes(booking.status)) {
            throw carpoolError(409, byDriver
                ? "A driver can only take back an invitation that hasn't been answered."
                : "Only a pending request or an approved seat can be withdrawn.");
        }
        const ride = await RideOffer.findById(booking.ride).session(session);
        if (booking.status === "approved") {
            if (hasDeparted(ride.rideDate, ride.departureTime, now)) throw carpoolError(409, "This ride has already left.");
            const freed = await RideOffer.updateOne({ _id: ride._id, seatsTaken: { $gt: 0 } }, { $inc: { seatsTaken: -1 } }, { session });
            if (freed.modifiedCount !== 1) throw carpoolError(409, "The ride's seats changed. Reload and try again.");
            await reopenRequestsFor([booking._id], session);
        }
        const previous = booking.status;
        booking.status = "withdrawn";
        booking.closedReason = byDriver ? "driver" : "passenger";
        booking.closedAt = new Date();
        await booking.save({ session });
        return { booking, ride, previous, byDriver };
    });

    const { booking, ride, previous, byDriver } = outcome;
    const { driver, passenger } = await partiesOf(booking);
    const journey = describeJourney(ride, ride.departureTime);
    const notificationWarning = byDriver
        ? await notify(passenger, req.user, {
            type: "carpool_invitation_withdrawn",
            title: "A carpool invitation was taken back",
            message: `${req.user.fullName} took back the invitation to the ride ${journey}.`,
            relatedResource: "carpool_ride", relatedResourceId: ride._id,
        })
        : await notify(driver, req.user, {
            type: "carpool_booking_withdrawn",
            title: previous === "approved" ? "A passenger left your carpool ride" : "A carpool seat request was withdrawn",
            message: previous === "approved"
                ? `${req.user.fullName} gave up their seat on your ride ${journey}. The seat is free again.`
                : `${req.user.fullName} withdrew their seat request for your ride ${journey}.`,
            relatedResource: "carpool_ride", relatedResourceId: ride._id,
        });
    res.json({
        message: byDriver ? "Invitation taken back." : previous === "approved" ? "You left the ride. Your seat is free again." : "Seat request withdrawn.",
        notificationWarning,
        booking: { _id: booking._id, status: booking.status },
    });
});

/* ================================================================== */
/* "I need a ride" posts                                               */
/* ================================================================== */

export const createRequests = respond(async (req, res) => {
    const body = requireBody(req.body);
    const now = cairoNow();
    const dates = readDates(body.rideDate, body.repeatWeeklyUntil, now);
    const direction = readDirection(body.direction);
    const pickupPoint = readPickupPoint(body.pickupPoint);
    const earliestTime = readTime(body.earliestTime, "earliest time");
    const latestTime = readTime(body.latestTime, "latest time");
    const note = readNote(body.note);
    if (earliestTime > latestTime) throw carpoolError(400, "The latest time must be the same as or after the earliest time.");
    if (hasDeparted(dates[0], latestTime, now)) throw carpoolError(400, "That time window has already passed. Choose a later date or time.");

    const seriesId = dates.length > 1 ? new mongoose.Types.ObjectId() : null;
    const requests = await inTransaction(async (session) => {
        const label = DIRECTION_LABELS[direction].toLowerCase();
        const posted = await RideRequest.find({ passenger: req.user._id, direction, rideDate: { $in: dates }, active: true })
            .select("rideDate").session(session);
        if (posted.length) {
            throw carpoolError(409, `You already asked for a ${label} ride on ${posted.map((item) => item.rideDate).sort().join(", ")}.`);
        }
        const seated = await RideBooking.find({ passenger: req.user._id, direction, rideDate: { $in: dates }, status: "approved" })
            .select("rideDate").session(session);
        if (seated.length) {
            throw carpoolError(409, `You already have a seat in a ${label} ride on ${seated.map((item) => item.rideDate).sort().join(", ")}.`);
        }
        const driving = await RideOffer.find({ driver: req.user._id, direction, rideDate: { $in: dates }, status: "open" })
            .select("rideDate").session(session);
        if (driving.length) {
            throw carpoolError(409, `You are driving your own ${label} ride on ${driving.map((item) => item.rideDate).sort().join(", ")}.`);
        }
        return RideRequest.insertMany(dates.map((rideDate) => ({
            passenger: req.user._id, rideDate, direction, pickupPoint, earliestTime, latestTime, note, seriesId,
        })), { session });
    });

    const passenger = { _id: req.user._id, fullName: req.user.fullName };
    res.status(201).json({
        message: requests.length === 1 ? "Ride request posted." : `${requests.length} weekly ride requests posted.`,
        requests: requests.map((request) => serializeRequest({ ...request.toObject(), passenger }, req.user, { invitations: [], now })),
    });
});

export const listRequests = respond(async (req, res) => {
    const { date, direction, pickupPoint, page, limit } = readListQuery(req.query);
    const now = cairoNow();
    const filter = {
        status: "open",
        passenger: { $ne: req.user._id },
        $and: [upcomingCondition("latestTime", now), ...(date ? [{ rideDate: date }] : [])],
        ...(direction && { direction }),
        ...(pickupPoint && { pickupPoint }),
    };
    const [requests, total] = await Promise.all([
        RideRequest.find(filter).populate("passenger", "fullName")
            .sort({ rideDate: 1, earliestTime: 1, _id: 1 }).skip((page - 1) * limit).limit(limit),
        RideRequest.countDocuments(filter),
    ]);
    const invitations = await RideBooking.find({
        driver: req.user._id, rideRequest: { $in: requests.map((request) => request._id) }, active: true,
    });
    const byRequest = new Map(invitations.map((booking) => [String(booking.rideRequest), booking]));
    res.json({
        requests: requests.map((request) => serializeRequest(request, req.user, { myInvitation: byRequest.get(String(request._id)) ?? null, now })),
        pagination: pagination(page, limit, total),
    });
});

export const listMyRequests = respond(async (req, res) => {
    const { when, page, limit } = readListQuery(req.query);
    const now = cairoNow();
    const filter = { passenger: req.user._id, rideDate: when === "upcoming" ? { $gte: now.date } : { $lt: now.date } };
    const order = when === "upcoming" ? 1 : -1;
    const [requests, total] = await Promise.all([
        RideRequest.find(filter).populate("passenger", "fullName")
            .sort({ rideDate: order, earliestTime: order, _id: order }).skip((page - 1) * limit).limit(limit),
        RideRequest.countDocuments(filter),
    ]);
    const invitations = await RideBooking.find({ rideRequest: { $in: requests.map((request) => request._id) }, source: "driver_invitation" })
        .populate({ path: "ride", populate: { path: "driver", select: DRIVER_FIELDS } }).sort({ createdAt: 1 });
    res.json({
        requests: requests.map((request) => serializeRequest(request, req.user, {
            invitations: invitations.filter((booking) => String(booking.rideRequest) === String(request._id)), now,
        })),
        pagination: pagination(page, limit, total),
    });
});

export const cancelRequest = respond(async (req, res) => {
    const requestId = readObjectId(req.params.id, "ride request");
    const outcome = await inTransaction(async (session) => {
        const request = await RideRequest.findOne({ _id: requestId, passenger: req.user._id }).session(session);
        if (!request) throw carpoolError(404, "Ride request not found.");
        if (request.status === "cancelled") throw carpoolError(409, "This ride request is already cancelled.");
        if (request.status === "matched") {
            throw carpoolError(409, "You already have a seat for this journey. To cancel, withdraw from that ride instead.");
        }
        const invitations = await RideBooking.find({ rideRequest: request._id, status: "invited" }).session(session);
        for (const invitation of invitations) {
            invitation.status = "declined";
            invitation.closedReason = "request_cancelled";
            invitation.closedAt = new Date();
            await invitation.save({ session });
        }
        request.status = "cancelled";
        request.cancelledAt = new Date();
        await request.save({ session });
        return { request, drivers: invitations.map((invitation) => invitation.driver) };
    });

    const drivers = await User.find({ _id: { $in: outcome.drivers } });
    const notificationWarning = await notifyAll(drivers.map((driver) => notify(driver, req.user, {
        type: "carpool_invitation_declined",
        title: "A carpool invitation was declined",
        message: `${req.user.fullName} no longer needs the ride ${describeJourney(outcome.request)}, so your invitation is closed.`,
        relatedResource: "carpool_request", relatedResourceId: outcome.request._id,
    })));
    res.json({ message: "Ride request cancelled.", notificationWarning, request: { _id: outcome.request._id, status: outcome.request.status } });
});

/** A driver answers a "need a ride" post by inviting its student onto one of the driver's rides. */
export const inviteToRide = respond(async (req, res) => {
    const requestId = readObjectId(req.params.id, "ride request");
    const rideId = readObjectId(req.body?.rideId, "ride of yours");
    const message = readNote(req.body?.message, "message");
    const now = cairoNow();
    const request = await RideRequest.findById(requestId).populate("passenger", DRIVER_FIELDS);
    if (!request || request.status !== "open") throw carpoolError(404, "This ride request is no longer open.");
    if (sameId(request.passenger, req.user._id)) throw carpoolError(400, "You cannot invite yourself.");
    if (hasDeparted(request.rideDate, request.latestTime, now)) throw carpoolError(409, "This ride request's time window has passed.");
    const ride = await RideOffer.findOne({ _id: rideId, driver: req.user._id });
    if (!ride || ride.status !== "open") throw carpoolError(404, "Choose one of your open rides.");
    if (ride.rideDate !== request.rideDate || ride.direction !== request.direction) {
        throw carpoolError(400, "Choose one of your rides on the same day and in the same direction as this request.");
    }
    if (hasDeparted(ride.rideDate, ride.departureTime, now)) throw carpoolError(409, "That ride has already left.");
    if (ride.seatsTaken >= ride.seatsTotal) throw carpoolError(409, "That ride is full.");

    let booking;
    try {
        booking = await RideBooking.create({
            ride: ride._id, driver: req.user._id, passenger: request.passenger._id, rideDate: ride.rideDate,
            direction: ride.direction, source: "driver_invitation", rideRequest: request._id, message, status: "invited",
        });
    } catch (error) {
        if (error?.code === 11000) throw carpoolError(409, "This student already has a request or invitation for that ride.");
        throw error;
    }
    const notificationWarning = await notify(request.passenger, req.user, {
        type: "carpool_invitation",
        title: "A driver offered you a ride",
        message: `${req.user.fullName} invited you to the ride ${describeJourney(ride, ride.departureTime)}, answering your request.${message ? ` Note: ${message}` : ""} Accept it to take the seat.`,
        relatedResource: "carpool_request", relatedResourceId: request._id,
    });
    res.status(201).json({ message: "Invitation sent. The student can accept or decline it.", notificationWarning, booking: { _id: booking._id, status: booking.status } });
});
