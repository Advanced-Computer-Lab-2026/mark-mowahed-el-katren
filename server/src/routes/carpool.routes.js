import { Router } from "express";
import {
    acceptInvitation, cancelRequest, cancelRide, createRequests, createRides, declineInvitation, decideBooking,
    getRide, inviteToRide, listMyBookings, listMyRequests, listMyRides, listPickupPoints, listRequests, listRides,
    requestSeat, withdrawBooking,
} from "../controllers/carpool.controller.js";
import { matchRides } from "../controllers/carpoolMatching.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

/**
 * Carpooling (Sprint 3, Member 2; timetable matching by Member 8). Normal and advising students
 * only; staff have no carpool role. Contract: docs/carpool-contract.md.
 *
 * ORDERING: fixed paths (/rides/mine, /bookings/mine, /requests/mine) come before /:id paths.
 */
const router = Router();

router.use(authenticate, requireRole("normal_student", "advising_student"));

router.get("/pickup-points", listPickupPoints);

// Timetable matching (Member 8): open rides on one day, scored against the student's classes.
router.get("/matches", matchRides);

// Ride offers
router.get("/rides", listRides);
router.post("/rides", createRides);
router.get("/rides/mine", listMyRides);
router.get("/rides/:id", getRide);
router.put("/rides/:id/cancel", cancelRide);
router.post("/rides/:id/bookings", requestSeat);

// Bookings (seat requests and invitations)
router.get("/bookings/mine", listMyBookings);
router.put("/bookings/:id/decision", decideBooking);
router.put("/bookings/:id/accept", acceptInvitation);
router.put("/bookings/:id/decline", declineInvitation);
router.put("/bookings/:id/withdraw", withdrawBooking);

// "I need a ride" posts
router.get("/requests", listRequests);
router.post("/requests", createRequests);
router.get("/requests/mine", listMyRequests);
router.put("/requests/:id/cancel", cancelRequest);
router.post("/requests/:id/invitations", inviteToRide);

export default router;
