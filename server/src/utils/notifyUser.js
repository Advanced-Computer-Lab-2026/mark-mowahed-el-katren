import { sendMail } from "../config/mailer.js";
import Notification from "../models/Notification.js";

/**
 * Sends a user both an in-app notification (req 5) and an email with the same
 * message. Call it after the triggering change is saved: a failure here is
 * logged and reported in the result, never thrown, so it can't undo or fail
 * the caller's request.
 *
 * Resolves to { emailSent, notificationCreated, emailPreviewUrl, outcomeMessage }, where
 * outcomeMessage is a sentence to append to the caller's success message.
 */
function escapeHtml(text) {
    if (!text) return "";
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function renderEmailHtml({ title, user, message, sender }) {
    const safeTitle = escapeHtml(title);
    const safeName = escapeHtml(user.fullName || "User");
    const safeMessage = escapeHtml(message).replace(/\n/g, "<br/>");
    const safeSenderName = sender?.fullName ? escapeHtml(sender.fullName) : null;
    const safeSenderEmail = sender?.email ? escapeHtml(sender.email) : null;

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
  .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; padding: 32px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
  .brand { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #2563eb; margin-bottom: 8px; }
  h1 { font-size: 20px; font-weight: 700; color: #0f172a; margin: 0 0 20px 0; border-bottom: 1px solid #f1f5f9; padding-bottom: 16px; }
  .greeting { font-size: 15px; font-weight: 600; color: #334155; margin-bottom: 12px; }
  .body-text { font-size: 15px; line-height: 1.6; color: #334155; margin-bottom: 24px; }
  .sender-box { padding: 14px 18px; background: #f8fafc; border-radius: 8px; border-left: 4px solid #2563eb; margin: 24px 0; }
  .sender-label { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; margin-bottom: 4px; }
  .sender-name { font-size: 14px; font-weight: 600; color: #0f172a; }
  .sender-email { font-size: 13px; color: #64748b; }
  .footer { margin-top: 24px; padding-top: 16px; border-top: 1px solid #f1f5f9; font-size: 12px; color: #94a3b8; }
</style>
</head>
<body>
  <div class="container">
    <div class="brand">German University in Cairo &bull; Scheduling & Advising</div>
    <h1>${safeTitle}</h1>
    <div class="greeting">Dear ${safeName},</div>
    <div class="body-text">${safeMessage}</div>
    ${safeSenderName ? `
    <div class="sender-box">
      <div class="sender-label">Coordinator / Sender Details</div>
      <div class="sender-name">${safeSenderName}</div>
      <div class="sender-email">${safeSenderEmail}</div>
    </div>
    ` : ""}
    <div class="footer">
      This is an automated notification from the University Scheduling System.
    </div>
  </div>
</body>
</html>`;
}

/**
 * Sends a user both an in-app notification (req 5) and an email with the same
 * message. Call it after the triggering change is saved: a failure here is
 * logged and reported in the result, never thrown, so it can't undo or fail
 * the caller's request.
 *
 * Resolves to { emailSent, notificationCreated, emailPreviewUrl, outcomeMessage }, where
 * outcomeMessage is a sentence to append to the caller's success message.
 */
export async function notifyUser(user, { type, title, message, sender, dedupeKey, relatedResource, relatedResourceId }) {
    let previewUrl = null;
    let emailSent = false;
    let notificationCreated = false;
    let notificationId = null;

    const notification = {
        recipient: user._id,
        type,
        title,
        message,
        sender: sender?._id || null,
        senderName: sender?.fullName || null,
        senderEmail: sender?.email || null,
        senderRole: sender?.role || (sender ? "coordinator" : null),
        relatedResource,
        relatedResourceId,
        ...(dedupeKey && { dedupeKey }),
    };

    // Scheduled notifications claim their unique key before email delivery. A repeated scan
    // sees the duplicate and skips both the in-app row and a second email.
    if (dedupeKey) {
        try {
            const created = await Notification.create(notification);
            notificationId = created._id;
            notificationCreated = true;
        } catch (error) {
            if (error.code === 11000) {
                return { emailSent: false, notificationCreated: false, duplicate: true,
                    emailPreviewUrl: null, outcomeMessage: "" };
            }
            console.error(`[notifications] could not notify ${user.email}:`, error.message);
        }
    }

    const fromAddress = sender?.email
        ? `"${sender.fullName || "Coordinator"}" <${sender.email}>`
        : undefined;

    try {
        const mailResult = await sendMail({
            from: fromAddress,
            to: user.email,
            subject: title,
            text: `Dear ${user.fullName},\n\n${message}\n\n${sender ? `Sent by: ${sender.fullName} (${sender.email})\n` : ""}University Scheduling System`,
            html: renderEmailHtml({ title, user, message, sender }),
        });
        previewUrl = mailResult?.previewUrl || null;
        emailSent = true;
    } catch (error) {
        console.error(`[mail] could not notify ${user.email}:`, error.message);
    }

    if (!dedupeKey) {
        try {
            await Notification.create({ ...notification, emailPreviewUrl: previewUrl });
            notificationCreated = true;
        } catch (error) {
            console.error(`[notifications] could not notify ${user.email}:`, error.message);
        }
    } else if (notificationId && previewUrl) {
        try {
            await Notification.updateOne({ _id: notificationId }, { $set: { emailPreviewUrl: previewUrl } });
        } catch (error) {
            console.error(`[notifications] could not update email preview for ${user.email}:`, error.message);
        }
    }

    return {
        emailSent,
        notificationCreated,
        emailPreviewUrl: previewUrl,
        outcomeMessage: emailSent && notificationCreated
            ? ` A notification email was sent to ${user.email}.`
            : emailSent
                ? " The email was sent, but the in-app notification could not be saved."
                : notificationCreated
                    ? " The in-app notification was saved, but the notification email could not be sent."
                    : " The notification could not be delivered.",
    };
}

export function formatDate(date) {
    return date.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });
}
