import nodemailer from "nodemailer";

const DEFAULT_FROM = "University Scheduling System <no-reply@guc.edu.eg>";

let transporterPromise = null;

/**
 * Uses the SMTP server from .env when SMTP_HOST is set. Otherwise (development)
 * it creates a throwaway Ethereal inbox: emails are captured, never delivered,
 * and each one gets a preview URL. This keeps dev from emailing real GUC addresses.
 */
function createTransporter() {
    if (process.env.SMTP_HOST) {
        const port = Number(process.env.SMTP_PORT) || 587;
        return Promise.resolve(
            nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port,
                secure: port === 465,
                auth: process.env.SMTP_USER
                    ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
                    : undefined,
            })
        );
    }

    if (process.env.NODE_ENV === "production") {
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
 * Sends one email. Resolves to { previewUrl }, where previewUrl is the Ethereal
 * link to view the message (null when real SMTP is used). Rejects on failure,
 * so callers decide whether a failed email should fail their request.
 */
export async function sendMail({ from, to, subject, text, html }) {
    const transporter = await getTransporter();
    const info = await transporter.sendMail({
        from: from || process.env.MAIL_FROM || DEFAULT_FROM,
        to,
        subject,
        text,
        ...(html && { html }),
    });

    const previewUrl = nodemailer.getTestMessageUrl(info) || null;
    if (previewUrl) {
        console.log(`[mail] "${subject}" to ${to}: ${previewUrl}`);
    }

    return { previewUrl };
}
