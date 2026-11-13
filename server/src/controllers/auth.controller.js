import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import PasswordResetOTP from "../models/PasswordResetOTP.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { sendPasswordResetCode } from "../services/email.service.js";
import OverrideRequest from "../models/OverrideRequest.js";
import { getExtraHoursByStudent } from "../services/extraHoursWorkflowLookup.js";
import { getSwapRequestsByStudent } from "../services/swapRequestWorkflowLookup.js";
import { deriveWorkflowStatus } from "../utils/workflowStatus.js";

// Computed once at startup. Used to burn the same bcrypt time when the email
// doesn't exist, so response timing doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);
const RESET_CODE_TTL_MS = 10 * 60 * 1000;
const RESET_CODE_COOLDOWN_MS = 60 * 1000;
const RESET_ATTEMPTS = 5;
const RESET_REQUEST_MESSAGE = "If an active account exists for that email, a reset code has been sent.";
const GUC_EMAIL_PATTERN = /^[^\s@]+@(student\.)?guc\.edu\.eg$/i;

function normalizeEmail(value) {
    return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isGucEmail(value) {
    return GUC_EMAIL_PATTERN.test(value);
}

function validatePassword(password) {
    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
        return "Password must be between 8 and 128 characters.";
    }

    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
        return "Password must include uppercase, lowercase, number, and special characters.";
    }

    return null;
}

function scheduleStatusLabel(user, schedule) {
    if (!schedule) {
        return user.studentType === "normal" ? "Not assigned" : "Not started";
    }

    if (user.studentType === "normal" && schedule.status === "processed") {
        return "Schedule assigned";
    }

    const labels = {
        draft: "Draft",
        ready_for_student_review: "Ready for student review",
        processed: "Processed",
    };

    return labels[schedule.status] || schedule.status;
}

function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        const error = new Error("JWT_SECRET is not configured.");
        error.statusCode = 500;
        throw error;
    }

    return secret;
}

export async function login(req, res, next) {
    try {
        const { email, password } = req.body ?? {};

        if (typeof email !== "string" || typeof password !== "string" || !password) {
            return res.status(400).json({ message: "Email and password are required." });
        }

        const normalizedEmail = email.trim().toLowerCase();
        if (!isGucEmail(normalizedEmail)) {
            return res.status(400).json({ message: "Enter a valid GUC email address." });
        }

        const user = await User.findOne({ email: normalizedEmail }).select("+passwordHash");

        // Always run one bcrypt comparison, whether or not the user exists.
        const passwordOk = user
            ? await user.verifyPassword(password)
            : (await bcrypt.compare(password, DUMMY_HASH), false);

        if (!user || !passwordOk) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        // Checked after the password so deactivation status is only revealed
        // to someone who actually knows the credentials.
        if (!user.isActive) {
            return res.status(403).json({ message: "This account is deactivated." });
        }

        const token = jwt.sign(
            { sub: user._id.toString(), tv: user.tokenVersion },
            getJwtSecret(),
            { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
        );

        // updateOne skips document validation, so a quirk in any one record
        // can never block a successful login.
        const lastLoginAt = new Date();
        await User.updateOne({ _id: user._id }, { $set: { lastLoginAt } });
        user.lastLoginAt = lastLoginAt;

        return res.json({ token, user: user.toJSON() });
    } catch (error) {
        return next(error);
    }
}

export async function logout(req, res, next) {
    try {
        // Bumping tokenVersion invalidates every JWT issued before now.
        await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
        return res.json({ message: "Logged out successfully." });
    } catch (error) {
        return next(error);
    }
}

export async function forgotPassword(req, res, next) {
    try {
        const email = normalizeEmail(req.body?.email);
        if (!isGucEmail(email)) {
            return res.status(400).json({ message: "Enter a valid GUC email address." });
        }

        const user = await User.findOne({ email });
        if (!user || !user.isActive) {
            // Keep invalid/deactivated-account timing closer to a real request so
            // the generic response cannot be used for simple account discovery.
            await bcrypt.compare("000000", DUMMY_HASH);
            return res.json({ message: RESET_REQUEST_MESSAGE });
        }

        const activeCode = await PasswordResetOTP.findOne({
            user: user._id,
            consumedAt: null,
            expiresAt: { $gt: new Date() },
        }).sort({ createdAt: -1 });

        if (activeCode && Date.now() - activeCode.createdAt.getTime() < RESET_CODE_COOLDOWN_MS) {
            return res.json({ message: RESET_REQUEST_MESSAGE });
        }

        await PasswordResetOTP.updateMany(
            { user: user._id, consumedAt: null },
            { $set: { consumedAt: new Date() } }
        );

        const code = String(crypto.randomInt(100000, 1000000));
        const codeHash = await bcrypt.hash(code, 12);
        const resetCode = await PasswordResetOTP.create({
            user: user._id,
            codeHash,
            expiresAt: new Date(Date.now() + RESET_CODE_TTL_MS),
            attemptsRemaining: RESET_ATTEMPTS,
        });

        let previewUrl = null;
        try {
            const result = await sendPasswordResetCode({ to: user.email, fullName: user.fullName, code });
            previewUrl = result?.previewUrl ?? null;
        } catch (error) {
            await PasswordResetOTP.deleteOne({ _id: resetCode._id });
            console.error(`[mail] Could not deliver password reset email for ${user.email}:`, error.message);
        }

        return res.json({
            message: RESET_REQUEST_MESSAGE,
            ...(previewUrl && { previewUrl }),
        });
    } catch (error) {
        return next(error);
    }
}

export async function resetPassword(req, res, next) {
    try {
        const email = normalizeEmail(req.body?.email);
        const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
        const newPassword = req.body?.newPassword;

        if (!isGucEmail(email) || !/^\d{6}$/.test(code)) {
            return res.status(400).json({ message: "Enter a valid email and six-digit reset code." });
        }

        const passwordError = validatePassword(newPassword);
        if (passwordError) {
            return res.status(400).json({ message: passwordError });
        }

        const user = await User.findOne({ email, isActive: true });
        const resetCode = user
            ? await PasswordResetOTP.findOne({
                user: user._id,
                consumedAt: null,
                expiresAt: { $gt: new Date() },
                attemptsRemaining: { $gt: 0 },
            }).sort({ createdAt: -1 }).select("+codeHash")
            : null;

        const codeOk = resetCode
            ? await bcrypt.compare(code, resetCode.codeHash)
            : (await bcrypt.compare(code, DUMMY_HASH), false);

        if (!resetCode || !codeOk) {
            if (resetCode) {
                const updated = await PasswordResetOTP.findOneAndUpdate(
                    { _id: resetCode._id, consumedAt: null, attemptsRemaining: { $gt: 0 } },
                    { $inc: { attemptsRemaining: -1 } },
                    { new: true }
                );
                if (updated?.attemptsRemaining === 0) {
                    await PasswordResetOTP.updateOne(
                        { _id: resetCode._id, consumedAt: null },
                        { $set: { consumedAt: new Date() } }
                    );
                }
            }
            return res.status(400).json({ message: "The reset code is invalid or has expired." });
        }

        const consumed = await PasswordResetOTP.findOneAndUpdate(
            {
                _id: resetCode._id,
                consumedAt: null,
                expiresAt: { $gt: new Date() },
                attemptsRemaining: { $gt: 0 },
            },
            { $set: { consumedAt: new Date() } },
            { new: true }
        );

        if (!consumed) {
            return res.status(400).json({ message: "The reset code is invalid or has expired." });
        }

        const passwordHash = await User.hashPassword(newPassword);
        await User.updateOne(
            { _id: user._id },
            { $set: { passwordHash }, $inc: { tokenVersion: 1 } }
        );
        await PasswordResetOTP.updateMany(
            { user: user._id, consumedAt: null },
            { $set: { consumedAt: new Date() } }
        );

        return res.json({ message: "Password reset successfully. You can now sign in." });
    } catch (error) {
        return next(error);
    }
}

export async function getMe(req, res, next) {
    try {
        const user = await User.findById(req.user._id).populate({
            path: "advisor",
            select: "fullName email",
        });

        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }

        const profile = user.toJSON();
        if (user.role === "student") {
            const schedule = await StudentSchedule.findOne({ student: user._id })
                .sort({ updatedAt: -1 })
                .select("status updatedAt scheduleGroup academicTerm")
                .populate("scheduleGroup", "groupNumber");
            profile.scheduleStatus = schedule?.status || "not_started";
            profile.scheduleStatusLabel = scheduleStatusLabel(user, schedule);
            profile.scheduleGroupNumber = schedule?.scheduleGroup?.groupNumber ?? null;
            const [pendingOverrides, extraHours] = user.studentType === "advising" ? await Promise.all([
                OverrideRequest.find({ student: user._id, status: "pending" }).select("updatedAt academicTerm"),
                getExtraHoursByStudent([user._id]),
            ]) : [[], new Map()];
            // Swaps are a normal-student feature (Reqs 35-39), so this mirrors the advising-only
            // lookup above: the student's own profile reads the same status a coordinator sees.
            const swaps = user.studentType === "normal" ? await getSwapRequestsByStudent([user._id]) : new Map();
            Object.assign(profile, deriveWorkflowStatus({ schedule, pendingOverrides, studentType: user.studentType,
                extraHoursRequests: extraHours.get(String(user._id)) ?? [],
                swapRequests: swaps.get(String(user._id)) ?? [] }));
        }

        return res.json({ user: profile });
    } catch (error) {
        return next(error);
    }
}
