import crypto from "node:crypto";
import CalendarConnection from "../models/CalendarConnection.js";
import CalendarOAuthState from "../models/CalendarOAuthState.js";
import User from "../models/User.js";
import { calendarEncryptionIsConfigured, decryptCalendarToken, encryptCalendarToken } from "../services/calendarTokenCrypto.js";
import { synchronizeProcessedSchedule } from "../services/calendarSync.js";
import {
    GOOGLE_CALENDAR_NAME,
    GOOGLE_CALENDAR_SCOPE,
    buildGoogleAuthorizationUrl,
    createGoogleCalendar,
    exchangeGoogleAuthorizationCode,
    findGoogleCalendar,
    googleCalendarIsConfigured,
    revokeGoogleToken,
} from "../services/googleCalendar.js";

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function httpError(statusCode, message) {
    return Object.assign(new Error(message), { statusCode });
}

function configurationReady() {
    return googleCalendarIsConfigured() && calendarEncryptionIsConfigured();
}

function stateHash(state) {
    return crypto.createHash("sha256").update(state).digest("hex");
}

function callbackUrl(result, reason = null) {
    let origin;
    try {
        origin = new URL(process.env.CLIENT_ORIGIN || "http://localhost:5173");
        if (!["http:", "https:"].includes(origin.protocol)) throw new Error("Unsupported protocol");
    } catch {
        origin = new URL("http://localhost:5173");
    }
    const url = new URL("/student", origin);
    url.searchParams.set("calendar", result);
    if (reason) url.searchParams.set("reason", reason);
    return url.toString();
}

async function consumeOAuthState(rawState) {
    if (typeof rawState !== "string" || rawState.length < 32 || rawState.length > 256) return null;
    return CalendarOAuthState.findOneAndDelete({
        stateHash: stateHash(rawState),
        expiresAt: { $gt: new Date() },
    });
}

function statusView(connection) {
    return {
        provider: "google",
        configured: configurationReady(),
        connected: Boolean(connection?.isConnected),
        needsReconnect: connection?.needsReconnect ?? false,
        calendarName: connection?.calendarName ?? null,
        connectedAt: connection?.connectedAt ?? null,
        lastSyncedAt: connection?.lastSyncedAt ?? null,
        lastSyncSummary: connection?.lastSyncSummary ?? null,
        lastSyncError: connection?.lastSyncError ?? null,
        lastSyncedTerm: connection?.lastSyncedTerm ?? null,
    };
}

export async function getCalendarStatus(req, res, next) {
    try {
        const connection = await CalendarConnection.findOne({ user: req.user._id })
            .populate("lastSyncedTerm", "academicYear season");
        return res.json({ calendar: statusView(connection) });
    } catch (error) {
        return next(error);
    }
}

export async function startGoogleAuthorization(req, res, next) {
    try {
        if (!configurationReady()) throw httpError(503, "Google Calendar is not configured for this application.");
        const state = crypto.randomBytes(32).toString("base64url");
        await CalendarOAuthState.deleteMany({ user: req.user._id });
        await CalendarOAuthState.create({
            user: req.user._id,
            stateHash: stateHash(state),
            expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS),
        });
        return res.json({ authorizationUrl: buildGoogleAuthorizationUrl(state, req.user.email) });
    } catch (error) {
        return next(error);
    }
}

export async function completeGoogleAuthorization(req, res) {
    const oauthState = await consumeOAuthState(req.query.state).catch(() => null);
    if (!oauthState) return res.redirect(303, callbackUrl("error", "expired"));
    if (req.query.error) return res.redirect(303, callbackUrl("error", "denied"));
    if (!configurationReady()) return res.redirect(303, callbackUrl("error", "configuration"));
    if (typeof req.query.code !== "string" || !req.query.code) {
        return res.redirect(303, callbackUrl("error", "provider"));
    }

    try {
        const user = await User.findOne({ _id: oauthState.user, isActive: true });
        if (!user || !["normal_student", "advising_student"].includes(user.permissionRole)) {
            return res.redirect(303, callbackUrl("error", "account"));
        }

        const token = await exchangeGoogleAuthorizationCode(req.query.code);
        const existing = await CalendarConnection.findOne({ user: user._id }).select("+refreshToken");
        const refreshToken = token.refresh_token
            || (existing?.refreshToken ? decryptCalendarToken(existing.refreshToken, user._id) : null);
        if (!refreshToken) return res.redirect(303, callbackUrl("error", "credential"));

        let calendar = existing?.calendarId
            ? await findGoogleCalendar(token.access_token, existing.calendarId)
            : null;
        if (!calendar) calendar = await createGoogleCalendar(token.access_token);

        const scopes = typeof token.scope === "string"
            ? token.scope.split(/\s+/).filter(Boolean)
            : [GOOGLE_CALENDAR_SCOPE];
        await CalendarConnection.findOneAndUpdate(
            { user: user._id },
            {
                $set: {
                    provider: "google",
                    refreshToken: encryptCalendarToken(refreshToken, user._id),
                    isConnected: true,
                    grantedScopes: scopes,
                    calendarId: calendar.id,
                    calendarName: calendar.summary || GOOGLE_CALENDAR_NAME,
                    connectedAt: new Date(),
                    needsReconnect: false,
                    lastSyncError: null,
                },
            },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        return res.redirect(303, callbackUrl("connected"));
    } catch (error) {
        console.error("[calendar] Google authorization failed:", error.message);
        return res.redirect(303, callbackUrl("error", "provider"));
    }
}

export async function syncMyCalendar(req, res, next) {
    try {
        const allowed = new Set(["academicTermId"]);
        if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)
            || Object.keys(req.body).some((key) => !allowed.has(key))) {
            throw httpError(400, "Send only the academic term to synchronize.");
        }
        const result = await synchronizeProcessedSchedule(req.user._id, req.body.academicTermId);
        return res.json(result);
    } catch (error) {
        return next(error);
    }
}

export async function disconnectCalendar(req, res, next) {
    try {
        const now = new Date();
        const connection = await CalendarConnection.findOneAndUpdate(
            {
                user: req.user._id,
                isConnected: true,
                $or: [
                    { syncLockUntil: null },
                    { syncLockUntil: { $exists: false } },
                    { syncLockUntil: { $lte: now } },
                ],
            },
            {
                $unset: { refreshToken: 1 },
                $set: {
                    isConnected: false,
                    needsReconnect: false,
                    syncLockUntil: null,
                    lastSyncError: null,
                },
            },
            { new: false }
        ).select("+refreshToken");
        if (!connection) {
            const connected = await CalendarConnection.exists({ user: req.user._id, isConnected: true });
            if (connected) throw httpError(409, "Wait for the calendar synchronization to finish, then disconnect.");
            throw httpError(404, "Google Calendar is not connected.");
        }

        let revoked = false;
        try {
            const refreshToken = decryptCalendarToken(connection.refreshToken, req.user._id);
            revoked = await revokeGoogleToken(refreshToken);
        } catch {
            // Removing the locally stored credential still prevents all future access.
        }
        await CalendarOAuthState.deleteMany({ user: req.user._id });
        return res.json({
            message: revoked
                ? "Google Calendar was disconnected. Existing calendar events were left in your Google account."
                : "Google Calendar was disconnected locally. Existing calendar events were left in your Google account.",
        });
    } catch (error) {
        return next(error);
    }
}
