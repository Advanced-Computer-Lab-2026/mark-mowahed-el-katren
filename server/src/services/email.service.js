import nodemailer from "nodemailer";

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function createTransport() {
    if (process.env.SMTP_HOST) {
        return nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === "true",
            auth: process.env.SMTP_USER
                ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
                : undefined,
        });
    }

    if (process.env.NODE_ENV === "production") {
        const error = new Error("Email delivery is not configured.");
        error.statusCode = 503;
        throw error;
    }

    return nodemailer.createTransport({ jsonTransport: true });
}

export async function sendPasswordResetCode({ to, fullName, code }) {
    const transporter = createTransport();
    const from = process.env.MAIL_FROM || "GUC Scheduling <no-reply@guc.edu.eg>";
    const safeFullName = escapeHtml(fullName);
    const safeCode = escapeHtml(code);

    await transporter.sendMail({
        from,
        to,
        subject: "Your GUC Scheduling password reset code",
        text: [
            `Hello ${fullName},`,
            "",
            `Your one-time password reset code is ${code}.`,
            "It expires in 10 minutes and can be used only once.",
            "",
            "If you did not request this change, you can ignore this email.",
        ].join("\n"),
        html: `
            <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033">
                <h2 style="margin-bottom:8px">Reset your password</h2>
                <p>Hello ${safeFullName},</p>
                <p>Use this one-time code to reset your GUC Scheduling password:</p>
                <div style="font-size:30px;font-weight:700;letter-spacing:8px;padding:18px 20px;background:#f3f6fb;border-radius:10px;text-align:center">${safeCode}</div>
                <p>This code expires in 10 minutes and can be used only once.</p>
                <p style="color:#667085">If you did not request this change, you can ignore this email.</p>
            </div>
        `,
    });

    if (!process.env.SMTP_HOST && process.env.NODE_ENV !== "production") {
        console.info(`[mail:development] Password reset code for ${to}: ${code}`);
    }
}
