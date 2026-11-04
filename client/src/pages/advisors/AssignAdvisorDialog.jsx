import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, FormField } from "../../components/ui";
import { emailResult, formatDateTime, requestError } from "./advisorsShared.js";
import "./Advisors.css";

/**
 * Req 14: assign or reassign a student's advisor. The dialog states what happens, so a
 * reassignment needs no second confirmation. Used from the assignment list and the student's record.
 */
export default function AssignAdvisorDialog({ student, onClose, onAssigned }) {
    const [advisors, setAdvisors] = useState(null);
    const [advisorId, setAdvisorId] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const current = student.advisor;

    useEffect(() => {
        const controller = new AbortController();
        axiosClient.get("/advisors", { signal: controller.signal })
            .then(({ data }) => setAdvisors(data.advisors))
            .catch((requestFailure) => {
                if (controller.signal.aborted) return;
                setAdvisors([]);
                setError(requestError(requestFailure, "We could not load the advisors."));
            });
        return () => controller.abort();
    }, []);

    const eligible = (advisors ?? []).filter((advisor) => advisor.inAdvisingSystem && advisor.isActive && advisor._id !== current?._id);
    const chosen = eligible.find((advisor) => advisor._id === advisorId);
    const history = [...(student.advisorHistory ?? [])].reverse();

    async function submit(event) {
        event.preventDefault();
        if (!advisorId) {
            setError("Choose an advisor.");
            return;
        }
        setSaving(true);
        setError("");
        try {
            const { data } = await axiosClient.put(`/students/${student._id}/advisor`, { advisorId });
            onAssigned(data, emailResult(data, [["View the advisor's email", "emailPreviewUrl"], ["View the student's email", "studentEmailPreviewUrl"]]));
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not assign this advisor."));
            setSaving(false);
        }
    }

    return (
        <Dialog
            open
            onClose={onClose}
            title={`${current ? "Change" : "Assign"} advisor for ${student.fullName}`}
            busy={saving}
            footer={<>
                <Button onClick={onClose} disabled={saving}>Cancel</Button>
                <Button variant="primary" type="submit" form="assign-advisor-form" loading={saving} disabled={!advisors}>{current ? "Change advisor" : "Assign advisor"}</Button>
            </>}
        >
            <form id="assign-advisor-form" className="advisor-dialog" noValidate onSubmit={submit}>
                <p className="advisor-note">
                    {[student.studentId, student.major || "Major undeclared", `Semester ${student.currentSemester}`].filter(Boolean).join(" · ")}
                    <br />
                    Current advisor: {current ? `${current.fullName} (${current.email})` : "none"}
                </p>

                {advisors && eligible.length === 0 ? (
                    <Alert tone="warning">
                        No {current ? "other " : ""}advisors are in the advising system. <Link to="/coordinator/advisors">Add one in Manage advisors</Link>.
                    </Alert>
                ) : (
                    <FormField label={current ? "New advisor" : "Advisor"} required>
                        <select data-autofocus value={advisorId} disabled={!advisors} onChange={(event) => { setAdvisorId(event.target.value); setError(""); }}>
                            <option value="">{advisors ? "Choose an advisor" : "Loading advisors..."}</option>
                            {eligible.map((advisor) => <option key={advisor._id} value={advisor._id}>{advisor.fullName} ({advisor.email})</option>)}
                        </select>
                    </FormField>
                )}

                {chosen && current && (
                    <p className="advisor-note">{student.fullName} moves from {current.fullName} to {chosen.fullName}. Their schedule, requests, plans and advisor history are kept.</p>
                )}
                {error && <Alert tone="error">{error}</Alert>}

                {history.length > 0 && (
                    <section aria-labelledby="advisor-history-heading">
                        <h3 id="advisor-history-heading" className="advisor-dialog-heading">Advisor history</h3>
                        <ul className="advisor-history-list">
                            {history.map((entry) => (
                                <li key={`${entry.advisor?._id}-${entry.assignedAt}`}>
                                    <strong>{entry.advisor?.fullName || "Advisor"}{entry.unassignedAt ? "" : " (current)"}</strong>
                                    <small className="muted">
                                        From {formatDateTime(entry.assignedAt)}{entry.assignedBy ? ` by ${entry.assignedBy.fullName}` : ""}
                                        {entry.unassignedAt ? ` to ${formatDateTime(entry.unassignedAt)}` : ""}
                                    </small>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </form>
        </Dialog>
    );
}
