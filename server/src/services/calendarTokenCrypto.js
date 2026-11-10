import crypto from "node:crypto";

function configurationError() {
    return Object.assign(new Error("Calendar credential encryption is not configured."), { statusCode: 503 });
}

function encryptionKey() {
    const encoded = process.env.CALENDAR_TOKEN_ENCRYPTION_KEY;
    if (!encoded) {
        throw configurationError();
    }

    let key;
    try {
        key = Buffer.from(encoded, "base64url");
    } catch {
        throw configurationError();
    }

    if (key.length !== 32) {
        throw configurationError();
    }
    return key;
}

export function calendarEncryptionIsConfigured() {
    try {
        encryptionKey();
        return true;
    } catch {
        return false;
    }
}

export function encryptCalendarToken(token, userId) {
    if (typeof token !== "string" || !token) {
        throw Object.assign(new Error("Google did not return a reusable calendar credential."), { statusCode: 502 });
    }

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
    cipher.setAAD(Buffer.from(String(userId)));
    const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);

    return {
        ciphertext: ciphertext.toString("base64url"),
        iv: iv.toString("base64url"),
        authTag: cipher.getAuthTag().toString("base64url"),
    };
}

export function decryptCalendarToken(encrypted, userId) {
    try {
        const decipher = crypto.createDecipheriv(
            "aes-256-gcm",
            encryptionKey(),
            Buffer.from(encrypted.iv, "base64url")
        );
        decipher.setAAD(Buffer.from(String(userId)));
        decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64url"));
        return Buffer.concat([
            decipher.update(Buffer.from(encrypted.ciphertext, "base64url")),
            decipher.final(),
        ]).toString("utf8");
    } catch (error) {
        if (error.statusCode) throw error;
        throw Object.assign(new Error("Google Calendar must be connected again before synchronizing."), {
            statusCode: 409,
            code: "CALENDAR_RECONNECT_REQUIRED",
        });
    }
}
