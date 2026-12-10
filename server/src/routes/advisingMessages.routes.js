import { Router } from "express";
import {
    countAudience,
    getMessage,
    listMessages,
    replyToMessage,
    searchRecipients,
    sendMessage,
} from "../controllers/advisingMessages.controller.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

// Everyone signed in has sent items and can reply to a message they received. Coordinators,
// advisors and students write new messages; the controller checks who each may reach.
router.use(authenticate);
router.get("/", listMessages);
router.get("/recipients", searchRecipients);
router.get("/audience", countAudience);
router.post("/", sendMessage);
router.get("/:id", getMessage);
router.post("/:id/reply", replyToMessage);

export default router;
