import { Router } from "express";
import {
    completeSwapRequest,
    getEligibleSwapRequests,
    getMySwapRequests,
    submitSwapRequest,
    withdrawSwapRequest,
} from "../controllers/swapRequests.controller.js";
import {
    cancelSwapWatch,
    createSwapWatch,
    getMySwapWatches,
    getSwapRequestAlert,
    updateSwapWatch,
} from "../controllers/swapWatches.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

/**
 * Whole-schedule swap requests (Reqs 35-39), agreed in docs/swap-request-contract.md.
 *
 * Only normal students take part in a whole-schedule swap, so the guard is applied once
 * here for every route. Authorization that depends on the record (a student reaching
 * only their own request) belongs in each controller, not in this file.
 *
 * Reqs 35-39 are mounted below, including Req 36's eligible-request list.
 *
 * Route plan and owners:
 *   POST /                    Req 35   Member 4  Submit a request for one or more desired groups.
 *   POST /:id/complete        Req 37   Member 4  Complete an eligible open request.
 *   GET  /mine                Req 38   Member 1  The signed-in student's own requests.
 *   PUT  /:id/withdraw        Req 39   Member 1  Withdraw the student's own open request.
 *   GET  /eligible            Req 36   Member 5  Open requests this student could complete.
 *   GET  /watches             Sprint 3 Member 7  The student's swap alerts (watches).
 *   POST /watches             Sprint 3 Member 7  Watch groups before a matching swap exists.
 *   PUT  /watches/:id         Sprint 3 Member 7  Change the watched groups.
 *   PUT  /watches/:id/cancel  Sprint 3 Member 7  Stop watching.
 *   GET  /:id/alert           Sprint 3 Member 7  Open the request a swap alert points to.
 *
 * ORDERING: register the fixed paths (/mine, /eligible, /watches) BEFORE any /:id route, or
 * Express will match them as an id. Add new fixed paths above the marker below.
 */
const router = Router();

router.use(authenticate, requireRole("normal_student"));

// Req 38: the signed-in student's own requests, and the ones they completed for others.
router.get("/mine", getMySwapRequests);
router.get("/eligible", getEligibleSwapRequests);

// Sprint 3 (Member 7): swap alerts. Matching itself is Member 4's services/swapWatchMatching.js.
router.get("/watches", getMySwapWatches);
router.post("/watches", createSwapWatch);
router.put("/watches/:id", updateSwapWatch);
router.put("/watches/:id/cancel", cancelSwapWatch);

// --- fixed paths: add above the marker ---

// Req 35: submit a request for one or more desired groups.
router.post("/", submitSwapRequest);

// --- /:id paths below ---

// Sprint 3 (Member 7): the destination of a swap_watch_match notification.
router.get("/:id/alert", getSwapRequestAlert);

// Req 37: complete an eligible open request, swapping both students atomically.
router.post("/:id/complete", completeSwapRequest);

// Req 39: withdraw the student's own open request.
router.put("/:id/withdraw", withdrawSwapRequest);

export default router;
