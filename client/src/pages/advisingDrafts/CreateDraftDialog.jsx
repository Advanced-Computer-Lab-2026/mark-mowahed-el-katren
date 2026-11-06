import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, FormField } from "../../components/ui";
import { formatDateTime, formatTerm } from "../students/studentsShared.js";
import { draftEditorPath, requestError } from "./advisingDraftsShared.js";
import "./AdvisingDrafts.css";

/**
 * Req 62: start an open draft schedule for an advising student. Only terms still open for
 * advising, with no schedule yet, are offered; the Schedule tab explains when there are none.
 */
export default function CreateDraftDialog({ student, basePath, terms, onClose }) {
    const navigate = useNavigate();
    const [termId, setTermId] = useState(terms.length === 1 ? terms[0]._id : "");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const chosen = terms.find((term) => term._id === termId);

    async function submit(event) {
        event.preventDefault();
        if (!termId) {
            setError({ message: "Choose a term." });
            return;
        }
        setSaving(true);
        setError(null);
        try {
            const { data } = await axiosClient.post(`/advising-schedules/students/${student._id}`, { academicTermId: termId });
            navigate(draftEditorPath(basePath, student._id, data.schedule._id), { state: { notice: data.message } });
        } catch (requestFailure) {
            setError({
                message: requestError(requestFailure, "We could not create this draft."),
                scheduleId: requestFailure.response?.data?.scheduleId ?? null,
            });
            setSaving(false);
        }
    }

    return (
        <Dialog
            open
            onClose={onClose}
            title={`Create a draft schedule for ${student.fullName}`}
            busy={saving}
            footer={<>
                <Button onClick={onClose} disabled={saving}>Cancel</Button>
                <Button variant="primary" type="submit" form="create-draft-form" loading={saving}>Create draft</Button>
            </>}
        >
            <form id="create-draft-form" className="draft-dialog" noValidate onSubmit={submit}>
                <FormField label="Term" required description="Only terms whose advising deadline hasn't passed, and that have no schedule for this student yet.">
                    <select data-autofocus value={termId} onChange={(event) => { setTermId(event.target.value); setError(null); }}>
                        <option value="">Choose a term</option>
                        {terms.map((term) => <option key={term._id} value={term._id}>{formatTerm(term)}</option>)}
                    </select>
                </FormField>
                {chosen && (
                    <p className="draft-note">
                        The draft can be changed until the advising deadline, {formatDateTime(chosen.advisingDeadline)}. The student sees it only once it is marked ready for review.
                    </p>
                )}
                {error && (
                    <Alert tone="error">
                        {error.message}
                        {error.scheduleId && <> <Link to={draftEditorPath(basePath, student._id, error.scheduleId)}>Open that schedule</Link>.</>}
                    </Alert>
                )}
            </form>
        </Dialog>
    );
}
