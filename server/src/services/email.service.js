import { sendMail } from "../config/mailer.js";

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

export async function sendPasswordResetCode({ to, fullName, code }) {
    const safeFullName = escapeHtml(fullName);
    const safeCode = escapeHtml(code);

    const subject = "Your GUC Scheduling password reset code";
    const text = [
        `Hello ${fullName},`,
        "",
        `Your one-time password reset code is ${code}.`,
        "It expires in 10 minutes and can be used only once.",
        "",
        "If you did not request this change, you can ignore this email.",
    ].join("\n");

    const html = `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033">
            <h2 style="margin-bottom:8px">Reset your password</h2>
            <p>Hello ${safeFullName},</p>
            <p>Use this one-time code to reset your GUC Scheduling password:</p>
            <div style="font-size:30px;font-weight:700;letter-spacing:8px;padding:18px 20px;background:#f3f6fb;border-radius:10px;text-align:center">${safeCode}</div>
            <p>This code expires in 10 minutes and can be used only once.</p>
            <p style="color:#667085">If you did not request this change, you can ignore this email.</p>
        </div>
    `;

    const { previewUrl } = await sendMail({ to, subject, text, html });

    if (!process.env.SMTP_HOST && process.env.NODE_ENV !== "production") {
        console.info(`[mail:development] Password reset code for ${to}: ${code}`);
    }

    return { previewUrl };
}
