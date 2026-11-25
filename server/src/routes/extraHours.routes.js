import { Router } from "express";
import { authenticate, requireRole, requireAdvisorInSystem } from "../middleware/auth.js";
import { extraHoursOptions, previewExtraHours, createExtraHours, listExtraHours,
    getExtraHours, decideExtraHours, withdrawExtraHours, listMyExtraHours,
    chooseMyExtraHoursSettlement, listMyExtraHoursFinancialRecords,
    listStaffExtraHoursFinancials, reverseExtraHoursFinancial,
    payExtraHoursFromWallet, startExtraHoursGatewayPayment, getExtraHoursGatewayPayment, syncExtraHoursGatewayPayment,
    cancelExtraHoursGatewayPayment, submitExtraHoursSandboxPayment, getMyFinancialDocument, downloadMyFinancialDocument,
    getStaffExtraHoursFinancial, exportStaffExtraHoursFinancials } from "../controllers/extraHours.controller.js";

const router = Router();
router.use(authenticate);
router.use((req, res, next) => req.user.permissionRole === "advisor" ? requireAdvisorInSystem(req, res, next) : next());
router.get("/options", requireRole("advisor"), extraHoursOptions);
router.post("/requests/preview", requireRole("advisor"), previewExtraHours);
router.post("/requests", requireRole("advisor"), createExtraHours);
router.get("/requests", requireRole("advisor", "coordinator", "administrator"), listExtraHours);
router.get("/requests/me", requireRole("advising_student"), listMyExtraHours);
router.get("/financial-records/me", requireRole("advising_student"), listMyExtraHoursFinancialRecords);
router.get("/financial-records/me/:id", requireRole("advising_student"), getMyFinancialDocument);
router.get("/financial-records/me/:id/pdf", requireRole("advising_student"), downloadMyFinancialDocument);
router.get("/financial-records/export", requireRole("coordinator", "administrator"), exportStaffExtraHoursFinancials);
router.get("/financial-records", requireRole("coordinator", "administrator"), listStaffExtraHoursFinancials);
router.get("/financial-records/:id", requireRole("coordinator", "administrator"), getStaffExtraHoursFinancial);
router.post("/financial-records/:id/reverse", requireRole("coordinator", "administrator"), reverseExtraHoursFinancial);
router.get("/requests/:id", requireRole("advisor", "coordinator", "administrator", "advising_student"), getExtraHours);
router.put("/requests/:id/decision", requireRole("coordinator"), decideExtraHours);
router.post("/requests/:id/withdraw", requireRole("advisor"), withdrawExtraHours);
router.post("/requests/:id/settlement-choice", requireRole("advising_student"), chooseMyExtraHoursSettlement);
router.post("/requests/:id/payments/wallet", requireRole("advising_student"), payExtraHoursFromWallet);
router.post("/requests/:id/payments/gateway", requireRole("advising_student"), startExtraHoursGatewayPayment);
router.get("/requests/:id/payments/:paymentId", requireRole("advising_student"), getExtraHoursGatewayPayment);
router.post("/requests/:id/payments/:paymentId/check", requireRole("advising_student"), syncExtraHoursGatewayPayment);
router.post("/requests/:id/payments/:paymentId/cancel", requireRole("advising_student"), cancelExtraHoursGatewayPayment);
router.post("/requests/:id/payments/:paymentId/sandbox", requireRole("advising_student"), submitExtraHoursSandboxPayment);
export default router;
