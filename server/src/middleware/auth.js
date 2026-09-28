import jwt from "jsonwebtoken";
import User from "../models/User.js";

function invalidToken(res) {
    return res.status(401).json({ message: "Invalid or expired token." });
}

export async function authenticate(req, res, next) {
    const authorization = req.get("authorization") || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);

    if (!match) {
        return res.status(401).json({ message: "Authentication required." });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
        const error = new Error("JWT_SECRET is not configured.");
        error.statusCode = 500;
        return next(error);
    }

    let payload;
    try {
        payload = jwt.verify(match[1], secret);
    } catch {
        return invalidToken(res);
    }

    if (
        typeof payload !== "object" ||
        typeof payload.sub !== "string" ||
        !Number.isInteger(payload.tv)
    ) {
        return invalidToken(res);
    }

    try {
        const user = await User.findById(payload.sub);
        if (!user || user.tokenVersion !== payload.tv) {
            return invalidToken(res);
        }

        if (!user.isActive) {
            return res.status(403).json({ message: "This account is deactivated." });
        }

        req.user = user;
        return next();
    } catch (error) {
        return next(error);
    }
}

export function requireRole(...allowedRoles) {
    return function checkRole(req, res, next) {
        if (!req.user || !allowedRoles.includes(req.user.permissionRole)) {
            return res.status(403).json({ message: "You do not have permission to do this." });
        }

        return next();
    };
}

export function requireAdvisorInSystem(req, res, next) {
    if (req.user?.role !== "advisor" || !req.user.inAdvisingSystem) {
        return res.status(403).json({ message: "This advisor is not in the advising system." });
    }

    return next();
}