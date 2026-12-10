import RideBooking from "../models/RideBooking.js";
import RideOffer from "../models/RideOffer.js";
import {
    cairoNow, carpoolError, readDate, readDirection, readPickupPoint, serializeRide, upcomingCondition,
} from "../services/carpool.js";
import { fitForRide, loadScheduleContext, publicContext } from "../services/carpoolMatching.js";

/**
 * Carpooling (Sprint 3, Member 8): matches other drivers' open rides on one day against the
 * student's processed timetable, so a morning ride that gets them in before their first class, or a
 * return ride that leaves after their last class, is marked as a fit. The backend's booking rules
 * (Member 2) stay the authority on who may actually book; this only annotates and sorts.
 * Contract: docs/carpool-contract.md.
 */

const DRIVER_FIELDS = "fullName email";

/**
 * GET /api/carpool/matches?date=&direction=&pickupPoint=
 * `date` is required so the result set is one day and can be sorted by fit. Returns the viewer's
 * schedule context for that day, then the open rides, each with a `fit`, fitting rides first.
 */
export async function matchRides(req, res, next) {
    try {
        if (req.query.date === undefined || req.query.date === "") {
            throw carpoolError(400, "Choose a date to match rides against your classes.");
        }
        const date = readDate(req.query.date);
        const direction = req.query.direction === undefined || req.query.direction === "" ? null : readDirection(req.query.direction);
        const pickupPoint = req.query.pickupPoint === undefined || req.query.pickupPoint === "" ? null : readPickupPoint(req.query.pickupPoint);
        const now = cairoNow();

        const context = await loadScheduleContext(req.user._id, date);
        const filter = {
            status: "open",
            driver: { $ne: req.user._id },
            rideDate: date,
            $expr: { $lt: ["$seatsTaken", "$seatsTotal"] },
            $and: [upcomingCondition("departureTime", now)],
            ...(direction && { direction }),
            ...(pickupPoint && { pickupPoint }),
        };
        const rides = await RideOffer.find(filter).populate("driver", DRIVER_FIELDS)
            .sort({ departureTime: 1, _id: 1 });
        const mine = await RideBooking.find({
            passenger: req.user._id, ride: { $in: rides.map((ride) => ride._id) }, active: true,
        });
        const byRide = new Map(mine.map((booking) => [String(booking.ride), booking]));

        // What the viewer already has for this day, per direction, so the screen never offers a seat
        // request the backend would refuse (you already have a seat, or you drive that journey).
        const [approvedSeats, ownRides] = await Promise.all([
            RideBooking.find({ passenger: req.user._id, rideDate: date, status: "approved" })
                .populate({ path: "ride", populate: { path: "driver", select: DRIVER_FIELDS } }),
            RideOffer.find({ driver: req.user._id, rideDate: date, status: "open" }),
        ]);
        const commitments = {};
        for (const direction of ["to_campus", "from_campus"]) {
            const seat = approvedSeats.find((booking) => booking.direction === direction);
            commitments[direction] = {
                seat: seat?.ride ? { departureTime: seat.ride.departureTime, driverName: seat.ride.driver?.fullName ?? null } : null,
                driving: ownRides.some((ride) => ride.direction === direction),
            };
        }

        const matched = rides.map((ride) => ({
            ...serializeRide(ride, req.user, { myBooking: byRide.get(String(ride._id)) ?? null, now }),
            fit: fitForRide(context, ride),
        }));
        // Fitting rides first; within each group the query's earliest-departure order is kept.
        matched.sort((a, b) => Number(b.fit.fits === true) - Number(a.fit.fits === true));

        res.json({ date, direction, pickupPoint, context: publicContext(context), commitments, rides: matched });
    } catch (error) {
        return next(error);
    }
}
