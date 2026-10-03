import { sendMail } from "../config/mailer.js";
import Notification from "../models/Notification.js";

/**
 * Sends a user both an in-app notification (req 5) and an email with the same
 * message. Call it after the triggering change is saved: a failure here is
 * logged and reported in the result, never thrown, so it can't undo or fail
 * the caller's request.
 *
 * Resolves to { emailSent, emailPreviewUrl, outcomeMessage }, where
 * outcomeMessage is a sentence to append to the caller's success message.
 */
export async function notifyUser(user, { type, title, message }) {
    try {
        await Notification.create({ recipient: user._id, type, title, message });
    } catch (error) {
        console.error(`[notifications] could not notify ${user.email}:`, error.message);
    }

    try {
        const { previewUrl } = await sendMail({
            to: user.email,
            subject: title,
            text: `Dear ${user.fullName},\n\n${message}\n\nUniversity Scheduling System`,
        });
        return {
            emailSent: true,
            emailPreviewUrl: previewUrl,
            outcomeMessage: ` A notification email was sent to ${user.email}.`,
        };
    } catch (error) {
        console.error(`[mail] could not notify ${user.email}:`, error.message);
        return {
            emailSent: false,
            emailPreviewUrl: null,
            outcomeMessage: " The notification email could not be sent.",
        };
    }
}

export function formatDate(date) {
    return date.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });
}
