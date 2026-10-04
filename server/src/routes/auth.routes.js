import { Router } from "express";
import {
    forgotPassword,
    getMe,
    login,
    logout,
    resetPassword,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.post("/login", login);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.post("/logout", authenticate, logout);
router.get("/me", authenticate, getMe);

export default router;
