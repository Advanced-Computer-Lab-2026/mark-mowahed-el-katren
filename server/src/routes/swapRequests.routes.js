import { Router } from "express";
import {
    completeSwapRequest,
    getMySwapRequests,
    submitSwapRequest,
    withdrawSwapRequest,
} from "../controllers/swapRequests.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

/**
 * Whole-schedule swap requests (Reqs 35-39), agreed in docs/swap-request-contract.md.
 *
 * Only normal students take part in a whole-schedule swap, so the guard is applied once
 * here for every route. Authorization that depends on the record (a student reaching
 * only their own request) belongs in each controller, not in this file.
 *
 * Reqs 35, 37, 38 and 39 are mounted below. Req 36 belongs to Member 5; until its route is
 * added, that path returns the standard 404 through notFound.
 *
 * Route plan and owners:
 *   POST /                Req 35  Member 4  Submit a request for one or more desired groups.
 *   POST /:id/complete    Req 37  Member 4  Complete an eligible open request.
 *   GET  /mine            Req 38  Member 1  The signed-in student's own requests.
 *   PUT  /:id/withdraw    Req 39  Member 1  Withdraw the student's own open request.
 *   GET  /eligible        Req 36  Member 5  Open requests this student could complete.
 *
 * ORDERING: register the fixed paths (/mine, /eligible) BEFORE any /:id route, or Express
 * will match them as an id. Add new fixed paths above the marker below.
 */
const router = Router();

router.use(authenticate, requireRole("normal_student"));

// Req 38: the signed-in student's own requests, and the ones they completed for others.
router.get("/mine", getMySwapRequests);

// --- fixed paths: add above the marker ---

// Req 35: submit a request for one or more desired groups.
router.post("/", submitSwapRequest);

// --- /:id paths below ---

// Req 37: complete an eligible open request, swapping both students atomically.
router.post("/:id/complete", completeSwapRequest);

// Req 39: withdraw the student's own open request.
router.put("/:id/withdraw", withdrawSwapRequest);

export default router;
