const GOOGLE_AUTHORIZATION_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";

export const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
export const UNIVERSITY_TIME_ZONE = "Africa/Cairo";
export const GOOGLE_CALENDAR_NAME = "GUC Schedule";

function providerError(message, { statusCode = 502, code = "GOOGLE_CALENDAR_ERROR" } = {}) {
    return Object.assign(new Error(message), { statusCode, code });
}

export function googleCalendarIsConfigured() {
    return Boolean(
        process.env.GOOGLE_CALENDAR_CLIENT_ID
        && process.env.GOOGLE_CALENDAR_CLIENT_SECRET
        && process.env.GOOGLE_CALENDAR_REDIRECT_URI
    );
}

function googleConfiguration() {
    if (!googleCalendarIsConfigured()) {
        throw providerError("Google Calendar is not configured for this application.", {
            statusCode: 503,
            code: "GOOGLE_CALENDAR_NOT_CONFIGURED",
        });
    }
    return {
        clientId: process.env.GOOGLE_CALENDAR_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CALENDAR_CLIENT_SECRET,
        redirectUri: process.env.GOOGLE_CALENDAR_REDIRECT_URI,
    };
}

async function responseJson(response) {
    const text = await response.text();
    if (!text) return {};
    try {
        return JSON.parse(text);
    } catch {
        return {};
    }
}

function reconnectError() {
    return providerError("Google Calendar access has expired. Connect Google Calendar again.", {
        statusCode: 409,
        code: "CALENDAR_RECONNECT_REQUIRED",
    });
}

async function tokenRequest(parameters) {
    let response;
    try {
        response = await fetch(GOOGLE_TOKEN_URL, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams(parameters),
            signal: AbortSignal.timeout(15000),
        });
    } catch {
        throw providerError("Google Calendar could not be reached. Try again.");
    }

    const body = await responseJson(response);
    if (!response.ok) {
        if (body.error === "invalid_grant") throw reconnectError();
        throw providerError("Google did not accept the calendar connection. Try connecting again.");
    }
    if (typeof body.access_token !== "string" || !body.access_token) {
        throw providerError("Google did not return calendar access. Try connecting again.");
    }
    return body;
}

export function buildGoogleAuthorizationUrl(state, loginHint = null) {
    const { clientId, redirectUri } = googleConfiguration();
    const url = new URL(GOOGLE_AUTHORIZATION_URL);
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", GOOGLE_CALENDAR_SCOPE);
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("prompt", "consent");
    url.searchParams.set("state", state);
    if (loginHint) url.searchParams.set("login_hint", loginHint);
    return url.toString();
}

export async function exchangeGoogleAuthorizationCode(code) {
    const { clientId, clientSecret, redirectUri } = googleConfiguration();
    return tokenRequest({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
    });
}

export async function refreshGoogleAccessToken(refreshToken) {
    const { clientId, clientSecret } = googleConfiguration();
    return tokenRequest({
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "refresh_token",
    });
}

async function calendarRequest(accessToken, path, { method = "GET", body } = {}) {
    let response;
    try {
        response = await fetch(`${GOOGLE_CALENDAR_API}${path}`, {
            method,
            headers: {
                authorization: `Bearer ${accessToken}`,
                ...(body ? { "content-type": "application/json" } : {}),
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
            signal: AbortSignal.timeout(15000),
        });
    } catch {
        throw providerError("Google Calendar could not be reached. Try again.");
    }

    const result = await responseJson(response);
    if (response.status === 401 || response.status === 403) throw reconnectError();
    if (!response.ok) {
        const error = providerError("Google Calendar could not complete the synchronization. Try again.");
        error.providerStatus = response.status;
        throw error;
    }
    return result;
}

export async function findGoogleCalendar(accessToken, calendarId) {
    try {
        return await calendarRequest(accessToken, `/calendars/${encodeURIComponent(calendarId)}`);
    } catch (error) {
        if (error.providerStatus === 404) return null;
        throw error;
    }
}

export async function createGoogleCalendar(accessToken) {
    const calendar = await calendarRequest(accessToken, "/calendars", {
        method: "POST",
        body: {
            summary: GOOGLE_CALENDAR_NAME,
            description: "Processed schedules synchronized by the GUC Scheduling application.",
            timeZone: UNIVERSITY_TIME_ZONE,
        },
    });
    if (typeof calendar.id !== "string" || !calendar.id) {
        throw providerError("Google did not create the schedule calendar. Try connecting again.");
    }
    return calendar;
}

export async function upsertGoogleEvent(accessToken, calendarId, eventId, event) {
    const eventPath = `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`;
    try {
        const updated = await calendarRequest(accessToken, eventPath, { method: "PATCH", body: event });
        return { action: "updated", eventId: updated.id || eventId };
    } catch (error) {
        if (error.providerStatus !== 404) throw error;
    }

    try {
        const created = await calendarRequest(accessToken, `/calendars/${encodeURIComponent(calendarId)}/events`, {
            method: "POST",
            body: { id: eventId, ...event },
        });
        return { action: "created", eventId: created.id || eventId };
    } catch (error) {
        if (error.providerStatus !== 409) throw error;
        const updated = await calendarRequest(accessToken, eventPath, { method: "PATCH", body: event });
        return { action: "updated", eventId: updated.id || eventId };
    }
}

export async function deleteGoogleEvent(accessToken, calendarId, eventId) {
    try {
        await calendarRequest(
            accessToken,
            `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
            { method: "DELETE" }
        );
        return true;
    } catch (error) {
        if (error.providerStatus === 404) return false;
        throw error;
    }
}

export async function revokeGoogleToken(refreshToken) {
    try {
        const response = await fetch(GOOGLE_REVOKE_URL, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ token: refreshToken }),
            signal: AbortSignal.timeout(15000),
        });
        return response.ok;
    } catch {
        return false;
    }
}
