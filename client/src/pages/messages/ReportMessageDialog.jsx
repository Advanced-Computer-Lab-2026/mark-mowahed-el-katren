import { useState } from "react";
import { Flag } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Button, Dialog, FormField } from "../../components/ui";
import { preview } from "./inboxShared.js";
import { REPORT_REASON_MAX, requestError } from "./messagesShared.js";

/**
 * Report one message from the other person for staff review. Coordinators and administrators see
 * the message, who sent it, who reported it and the reason; the sender is not told.
 */
export default function ReportMessageDialog({ message, onClose, onReported }) {
    const [reason, setReason] = useState("");
    const [error, setError] = useState("");
    const [sending, setSending] = useState(false);

    async function submit(event) {
        event.preventDefault();
        if (!reason.trim()) {
            setError("Say why you are reporting this message.");
            return;
        }
        setSending(true);
        setError("");
        try {
            await axiosClient.post("/messages/reports", { messageId: message._id, reason: reason.trim() });
            onReported(message._id);
        } catch (requestFailure) {
            // Reported before (perhaps on another visit): it is already with staff.
            if (requestFailure.response?.status === 409) {
                onReported(message._id);
                return;
            }
            setError(requestError(requestFailure, "We could not report this message."));
            setSending(false);
        }
    }

    return (
        <Dialog open onClose={onClose} title="Report this message" busy={sending}
            footer={<>
                <Button onClick={onClose} disabled={sending}>Cancel</Button>
                <Button variant="primary" type="submit" form="report-message-form" icon={Flag} loading={sending}>Report message</Button>
            </>}>
            <form id="report-message-form" className="report-form" noValidate onSubmit={submit}>
                <blockquote className="report-quote">
                    <strong>{message.senderName}</strong>
                    <span>{preview(message.body, 300)}</span>
                </blockquote>
                <FormField label="Why are you reporting it?" required
                    description={`Coordinators and administrators will see this message, who sent it and your reason. The sender isn't told. ${reason.length} of ${REPORT_REASON_MAX} characters.`}
                    error={error}>
                    <textarea data-autofocus rows={4} value={reason} maxLength={REPORT_REASON_MAX}
                        onChange={(event) => { setReason(event.target.value); setError(""); }} />
                </FormField>
            </form>
        </Dialog>
    );
}
