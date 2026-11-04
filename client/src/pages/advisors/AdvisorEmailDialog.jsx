import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, FormField } from "../../components/ui";
import { STAFF_EMAIL_PATTERN, emailResult, requestError, studentCount } from "./advisorsShared.js";
import "./Advisors.css";

const LOOKUP_DELAY_MS = 300;

/**
 * Reqs 11-13: the coordinator enters an advisor's GUC email. Once it is valid, the advisor's
 * name is shown with the action that applies. The server emails the advisor after either change.
 */
export default function AdvisorEmailDialog({ onClose, onChanged }) {
    const [email, setEmail] = useState("");
    // status: idle | loading | found | error
    const [lookup, setLookup] = useState({ status: "idle" });
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");

    const trimmed = email.trim();
    const isValid = STAFF_EMAIL_PATTERN.test(trimmed);
    const advisor = lookup.status === "found" ? lookup.advisor : null;

    useEffect(() => {
        if (!isValid) {
            setLookup({ status: "idle" });
            return undefined;
        }
        const controller = new AbortController();
        setLookup({ status: "loading" });
        const timer = setTimeout(async () => {
            try {
                const { data } = await axiosClient.get("/advisors/lookup", { params: { email: trimmed }, signal: controller.signal });
                setLookup({ status: "found", advisor: data.advisor });
            } catch (error) {
                if (!controller.signal.aborted) setLookup({ status: "error", message: requestError(error, "We could not look up this email.") });
            }
        }, LOOKUP_DELAY_MS);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [isValid, trimmed]);

    async function run(path, fallback) {
        setSaving(true);
        setSaveError("");
        try {
            const { data } = await axiosClient.post(path, { email: trimmed });
            onChanged(emailResult(data, [["View the email", "emailPreviewUrl"]]));
        } catch (error) {
            setSaveError(requestError(error, fallback));
            setSaving(false);
        }
    }

    const canAdd = advisor && !advisor.inAdvisingSystem && advisor.isActive;
    const canRemove = advisor?.inAdvisingSystem && advisor.assignedStudentCount === 0;
    const formatError = trimmed.includes("@") && !isValid ? "Advisor emails end in @guc.edu.eg." : undefined;

    return (
        <Dialog
            open
            onClose={onClose}
            title="Add or remove an advisor"
            size="sm"
            busy={saving}
            footer={<>
                <Button onClick={onClose} disabled={saving}>Cancel</Button>
                {canAdd && <Button variant="primary" loading={saving} onClick={() => run("/advisors", "We could not add this advisor.")}>Add to advising system</Button>}
                {canRemove && <Button variant="danger" loading={saving} onClick={() => run("/advisors/remove", "We could not remove this advisor.")}>Remove from advising system</Button>}
            </>}
        >
            <form className="advisor-dialog" noValidate onSubmit={(event) => event.preventDefault()}>
                <FormField label="Advisor's GUC email" required error={formatError}>
                    <input data-autofocus type="email" autoComplete="off" value={email} onChange={(event) => { setEmail(event.target.value); setSaveError(""); }} />
                </FormField>

                {lookup.status === "loading" && <p className="advisor-note" role="status">Looking up this email...</p>}
                {lookup.status === "error" && <Alert tone="error">{lookup.message}</Alert>}

                {advisor && (
                    <div className="advisor-found">
                        <strong>{advisor.fullName}</strong>
                        <span className="advisor-note">{advisor.email}</span>
                        <span className="advisor-badges">
                            {advisor.inAdvisingSystem ? <span className="badge badge-success">In the advising system</span> : <span className="badge">Not in the advising system</span>}
                            {!advisor.isActive && <span className="badge badge-danger">Account deactivated</span>}
                        </span>
                    </div>
                )}

                {advisor && !advisor.isActive && !advisor.inAdvisingSystem && <p className="advisor-note">A deactivated account can't be added.</p>}
                {canRemove && <p className="advisor-note">They leave the advising system and get an email. Their past actions stay in the history.</p>}
                {canAdd && <p className="advisor-note">They can then be assigned advising students, and they get an email.</p>}
                {advisor?.inAdvisingSystem && advisor.assignedStudentCount > 0 && (
                    <Alert tone="warning">
                        {advisor.fullName} still has {studentCount(advisor.assignedStudentCount)}. <Link to={`/coordinator/advisor-assignments?advisor=${advisor._id}`}>Reassign them</Link> before removing this advisor.
                    </Alert>
                )}
                {saveError && <Alert tone="error">{saveError}</Alert>}
            </form>
        </Dialog>
    );
}
