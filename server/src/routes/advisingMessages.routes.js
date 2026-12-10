import { Router } from "express";
import {
    countAudience,
    blockMessageUser,
    getConversation,
    getMessage,
    listConversations,
    listMessageBlocks,
    listMessageReports,
    listMessages,
    markConversationRead,
    openConversation,
    reportConversationMessage,
    replyToMessage,
    reviewMessageReport,
    searchConversationPeople,
    searchRecipients,
    sendConversationMessage,
    sendMessage,
    unblockMessageUser,
} from "../controllers/advisingMessages.controller.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

// Everyone signed in has sent items and can reply to a message they received. Coordinators,
// advisors and students write new messages; the controller checks who each may reach.
router.use(authenticate);
router.get("/", listMessages);
// Direct conversation routes precede the legacy /:id message routes below.
router.get("/people", searchConversationPeople);
router.get("/conversations", listConversations);
router.post("/conversations", openConversation);
router.get("/conversations/:id", getConversation);
router.post("/conversations/:id/messages", sendConversationMessage);
router.post("/conversations/:id/read", markConversationRead);
router.get("/blocks", listMessageBlocks);
router.put("/blocks/:userId", blockMessageUser);
router.delete("/blocks/:userId", unblockMessageUser);
router.get("/reports", listMessageReports);
router.post("/reports", reportConversationMessage);
router.patch("/reports/:reportId", reviewMessageReport);
router.get("/recipients", searchRecipients);
router.get("/audience", countAudience);
router.post("/", sendMessage);
router.get("/:id", getMessage);
router.post("/:id/reply", replyToMessage);

export default router;
