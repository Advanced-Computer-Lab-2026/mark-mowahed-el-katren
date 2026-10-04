import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

// Computed once at startup. Used to burn the same bcrypt time when the email
// doesn't exist, so response timing doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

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

export function getMe(req, res) {
    return res.json({ user: req.user.toJSON() });
}