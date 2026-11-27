import nodemailer from "nodemailer";
import { readFile } from "node:fs/promises";

const DEFAULT_FROM = "University Scheduling System <no-reply@guc.edu.eg>";

let transporterPromise = null;

/**
 * Uses the SMTP server from .env when SMTP_HOST is set. Otherwise (development)
 * it creates a throwaway Ethereal inbox: emails are captured, never delivered,
 * and each one gets a preview URL. This keeps dev from emailing real GUC addresses.
 */
function createTransporter() {
    if (process.env.EVALUATION_MODE === "1" && process.env.EVALUATION_MAIL_MODE === "capture") {
        return Promise.resolve(nodemailer.createTransport({ jsonTransport: true }));
    }
    if (process.env.SMTP_HOST) {
        const port = Number(process.env.SMTP_PORT) || 587;
        if (process.env.EVALUATION_MODE === "1" && !process.env.MAIL_FROM) {
            return Promise.reject(new Error("Set MAIL_FROM to an address authorized by your SMTP provider."));
        }
        return Promise.resolve(
            nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port,
                secure: port === 465,
                connectionTimeout: 15000,
                greetingTimeout: 15000,
                socketTimeout: 30000,
                requireTLS: process.env.SMTP_REQUIRE_TLS === "true",
                auth: process.env.SMTP_USER
                    ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
                    : undefined,
            })
        );
    }

    if (process.env.NODE_ENV === "production" || process.env.EVALUATION_MODE === "1") {
        return Promise.reject(new Error("SMTP_HOST is not configured."));
    }

    return nodemailer.createTestAccount().then((account) => {
        console.log(`[mail] using Ethereal test inbox ${account.user}`);
        return nodemailer.createTransport({
            host: account.smtp.host,
            port: account.smtp.port,
            secure: account.smtp.secure,
            auth: { user: account.user, pass: account.pass },
        });
    });
}

// A delivery-only mapping: never change users.email, API responses or visible identities.
// Plain addresses only; reject the entire message if any identity is not explicitly mapped.
export function mapEvaluationRecipients(to, config) {
    const normalize = (value) => {
        if (typeof value !== "string" || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value.trim())) {
            throw new Error("Evaluation routing requires plain email addresses.");
        }
        return value.trim().toLowerCase();
    };
    if (!Array.isArray(config.allowedRecipients) || !config.routes || typeof config.routes !== "object") {
        throw new Error("Invalid evaluation mail routing file.");
    }
    const allowed = new Set(config.allowedRecipients.map(normalize));
    const routes = new Map(Object.entries(config.routes).map(([source, target]) => [normalize(source), normalize(target)]));
    const recipients = (Array.isArray(to) ? to : [to]).map((source) => {
        const target = routes.get(normalize(source));
        if (!target || !allowed.has(target)) throw new Error("Evaluation recipient is not mapped to an allowed inbox.");
        return target;
    });
    if (!recipients.length) throw new Error("An email recipient is required.");
    return [...new Set(recipients)];
}

export async function verifyMailTransport() {
    if (process.env.EVALUATION_MODE === "1" && process.env.EVALUATION_MAIL_MODE === "capture") {
        return { mode: "capture", verified: false };
    }
    const transporter = await getTransporter();
    await transporter.verify();
    return { mode: process.env.SMTP_HOST ? "smtp" : "ethereal", verified: true };
}

function getTransporter() {
    if (!transporterPromise) {
        // Reset on failure so a temporary network error doesn't disable email until restart.
        transporterPromise = createTransporter().catch((error) => {
            transporterPromise = null;
            throw error;
        });
    }
    return transporterPromise;
}

/**
 * Outside production, MAIL_REDIRECT_TO sends every email to that one inbox instead, with the
 * intended recipient in the subject, so seeded accounts' real GUC addresses never get mail.
 */
function redirectTarget() {
    const target = process.env.MAIL_REDIRECT_TO?.trim();
    if (!target) return null;
    if (process.env.NODE_ENV === "production") {
        console.warn("[mail] MAIL_REDIRECT_TO is ignored in production.");
        return null;
    }
    return target;
}

/**
 * Sends one email. Resolves to { previewUrl }, where previewUrl is the Ethereal
 * link to view the message (null when real SMTP is used). Rejects on failure,
 * so callers decide whether a failed email should fail their request.
 */
export async function sendMail({ from, to, subject, text, html }) {
    const evaluation = process.env.EVALUATION_MODE === "1";
    const capture = evaluation && process.env.EVALUATION_MAIL_MODE === "capture";
    // Outside evaluation mode, MAIL_REDIRECT_TO sends every email to one inbox (never in production).
    const redirectTo = evaluation ? null : redirectTarget();
    let recipients = redirectTo || to;
    if (evaluation && !capture) {
        if (!process.env.EVALUATION_MAIL_MAP) throw new Error("Evaluation mail routing is not configured.");
        const mapping = JSON.parse(await readFile(process.env.EVALUATION_MAIL_MAP, "utf8"));
        recipients = mapEvaluationRecipients(to, mapping);
    }
    const transporter = await getTransporter();
    const info = await transporter.sendMail({
        from: evaluation ? (process.env.MAIL_FROM || DEFAULT_FROM) : (from || process.env.MAIL_FROM || DEFAULT_FROM),
        to: recipients,
        subject: redirectTo ? `[to ${to}] ${subject}` : subject,
        text,
        ...(html && { html }),
    });
    if (info.rejected?.length) throw new Error("SMTP rejected one or more recipients.");

    if (redirectTo) {
        console.log(`[mail] "${subject}" for ${to} redirected to ${redirectTo}`);
    }

    const previewUrl = nodemailer.getTestMessageUrl(info) || null;
    if (previewUrl) {
        console.log(`[mail] "${subject}" to ${redirectTo || to}: ${previewUrl}`);
    }

    return { previewUrl, messageId: info.messageId, captured: capture };
}
