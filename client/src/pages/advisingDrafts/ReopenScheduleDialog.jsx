import { useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, FormField } from "../../components/ui";
import { formatTerm } from "../students/studentsShared.js";
import { requestError } from "./advisingDraftsShared.js";

const MAX_REASON_LENGTH = 1000;

function validate(reason) {
    const text = reason.trim();
    if (!text) return "Give a reason for reopening the schedule.";
    if (text.length > MAX_REASON_LENGTH) return `Keep the reason to ${MAX_REASON_LENGTH} characters or fewer.`;
    return "";
}

/**
 * Req 82: reopen a processed advising schedule with a required reason. The dialog states the
 * consequence, so no second confirmation follows. A failed reopen keeps the typed reason.
 */
export default function ReopenScheduleDialog({ draft, studentName, onClose, onReopened }) {
    const [reason, setReason] = useState("");
    const [fieldError, setFieldError] = useState("");
    const [submitError, setSubmitError] = useState("");
    const [saving, setSaving] = useState(false);

    async function submit(event) {
        event.preventDefault();
        const error = validate(reason);
        setFieldError(error);
        setSubmitError("");
        if (error) {
            event.currentTarget.querySelector("textarea")?.focus();
            return;
        }
        setSaving(true);
        try {
            const { data } = await axiosClient.post(`/advising-schedules/${draft._id}/reopen`, {
                reason: reason.trim(),
                expectedUpdatedAt: draft.updatedAt,
            });
            onReopened(data.message);
        } catch (failure) {
            setSubmitError(requestError(failure, "We could not reopen this schedule."));
            setSaving(false);
        }
    }

    return (
        <Dialog
            open
            onClose={onClose}
            title={`Reopen ${studentName}'s ${formatTerm(draft.academicTerm)} schedule`}
            busy={saving}
            footer={<>
                <Button onClick={onClose} disabled={saving}>Cancel</Button>
                <Button variant="primary" type="submit" form="reopen-schedule-form" loading={saving}>Reopen schedule</Button>
            </>}
        >
            <form id="reopen-schedule-form" className="draft-dialog" noValidate onSubmit={submit}>
                <p>
                    The schedule becomes a draft again and is hidden from {studentName} until it is completed, validated and marked ready for review again. {studentName} is notified. Assigned sessions and their seats are kept.
                </p>
                {submitError && <Alert tone="error">{submitError}</Alert>}
                <FormField
                    label="Reason"
                    required
                    error={fieldError}
                    description="Recorded in the schedule's processing history with your name. The student doesn't see it."
                >
                    <textarea
                        rows={4}
                        maxLength={MAX_REASON_LENGTH}
                        value={reason}
                        data-autofocus=""
                        onChange={(event) => { setReason(event.target.value); if (fieldError) setFieldError(""); }}
                    />
                </FormField>
            </form>
        </Dialog>
    );
}
