import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { GraduationCap, Pencil, Plus } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, EmptyState, ErrorState, FormField, LoadingState } from "../../components/ui";
import {
    EXIT_EXAM_STATUS_LABELS,
    PLAN_STATUS_LABELS,
    formatDateTime,
    requestError,
    statusBadge,
} from "./graduationPlansShared.js";
import "./GraduationPlans.css";

function ExitExamRequestPanel({ student }) {
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState("");
    const [reasonError, setReasonError] = useState("");
    const [requestErrorMessage, setRequestErrorMessage] = useState("");
    const [notificationWarning, setNotificationWarning] = useState("");
    const [saving, setSaving] = useState(false);
    const retry = useCallback(() => setReloadKey((value) => value + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setState({ status: "loading" });
            try {
                const { data } = await axiosClient.get(`/exit-exam-requests/options/students/${student._id}`, { signal: controller.signal });
                setState({ status: "ready", options: data });
            } catch (error) {
                if (!controller.signal.aborted) {
                    setState({ status: "error", message: requestError(error, "We could not check exit-exam eligibility."), retry: error.response?.status !== 404 });
                }
            }
        }
        load();
        return () => controller.abort();
    }, [reloadKey, student._id]);

    async function submit(event) {
        event.preventDefault();
        const trimmedReason = reason.trim();
        if (trimmedReason.length < 10 || trimmedReason.length > 1000) {
            setReasonError("Explain why the course cannot be placed in a valid graduation-plan term (10 to 1000 characters).");
            return;
        }
        const course = state.options?.requestableCourse;
        if (!course) return;

        setSaving(true);
        setReasonError("");
        setRequestErrorMessage("");
        setNotificationWarning("");
        try {
            const { data } = await axiosClient.post("/exit-exam-requests", {
                studentId: student._id,
                courseId: course._id,
                reason: trimmedReason,
            });
            setState({
                status: "ready",
                options: {
                    rejectedRequests: state.options?.rejectedRequests ?? [],
                    requestableCourse: null,
                    existingRequest: data.request,
                    message: "This course already has an exit-exam request awaiting a coordinator decision.",
                },
            });
            setOpen(false);
            setReason("");
            if (data.notificationWarning) setNotificationWarning(data.notificationWarning);
        } catch (error) {
            setRequestErrorMessage(requestError(error, "We could not submit this exit-exam request."));
        } finally {
            setSaving(false);
        }
    }

    const options = state.status === "ready" ? state.options : null;
    const currentRequest = options?.existingRequest;

    return (
        <section className="card graduation-plan-assignments exit-exam-request-panel" aria-labelledby="exit-exam-request-heading">
            <h2 id="exit-exam-request-heading">Exit-exam request</h2>
            {state.status === "loading" && <LoadingState label="Checking exit-exam eligibility..." />}
            {state.status === "error" && <ErrorState message={state.message} onRetry={state.retry ? retry : undefined} />}
            {options && currentRequest && (
                <>
                    <p><strong>{currentRequest.courseCode}</strong> — {currentRequest.courseTitle}</p>
                    <p><span className={statusBadge(currentRequest.status)}>{EXIT_EXAM_STATUS_LABELS[currentRequest.status]}</span></p>
                    <p>{options.message}</p>
                    {currentRequest.responseNote && <p><strong>Coordinator response:</strong> {currentRequest.responseNote}</p>}
                </>
            )}
            {options?.rejectedRequests?.length > 0 && (
                <div aria-label="Rejected exit-exam requests">
                    <h3>Previous rejected requests</h3>
                    {options.rejectedRequests.map((request) => (
                        <article key={request._id}>
                            <p><strong>{request.courseCode}</strong> — {request.courseTitle}</p>
                            <p><span className={statusBadge(request.status)}>{EXIT_EXAM_STATUS_LABELS[request.status]}</span></p>
                            <p><strong>Submitted reason:</strong> {request.reason}</p>
                            <p><strong>Coordinator response:</strong> {request.responseNote}</p>
                            <p className="muted">Decided {formatDateTime(request.decidedAt)}</p>
                        </article>
                    ))}
                </div>
            )}
            {options && !currentRequest && !options.requestableCourse && <p className="muted">{options.message || "An exit-exam request is available only when exactly one failed course remains."}</p>}
            {options?.requestableCourse && (
                <>
                    <p><strong>{options.requestableCourse.canonicalCode}</strong> — {options.requestableCourse.title}</p>
                    <p className="muted">Request an exit exam only when this failed course has no valid placement in the next Winter, Spring or Summer terms. The coordinator reviews your explanation.</p>
                    <Button variant="primary" icon={Plus} onClick={() => { setReason(""); setReasonError(""); setRequestErrorMessage(""); setOpen(true); }}>Request exit exam</Button>
                </>
            )}
            {notificationWarning && <Alert tone="warning" onDismiss={() => setNotificationWarning("")}>{notificationWarning}</Alert>}
            <Dialog
                open={open}
                onClose={() => { if (!saving) setOpen(false); }}
                title="Request an exit exam"
                busy={saving}
                footer={<>
                    <Button onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
                    <Button variant="primary" type="submit" form="exit-exam-request-form" loading={saving}>Submit request</Button>
                </>}
            >
                <form id="exit-exam-request-form" className="exit-exam-request-form" noValidate onSubmit={submit}>
                    <p><strong>{options?.requestableCourse?.canonicalCode}</strong> — {options?.requestableCourse?.title}</p>
                    <FormField label="Why the course cannot be placed" required error={reasonError} description="Explain why it cannot be assigned to a valid upcoming term, such as its season or remaining prerequisite and placement constraints.">
                        <textarea
                            data-autofocus
                            rows={5}
                            maxLength={1000}
                            value={reason}
                            onChange={(event) => { setReason(event.target.value); if (reasonError) setReasonError(""); }}
                        />
                    </FormField>
                    {requestErrorMessage && <Alert tone="error">{requestErrorMessage}</Alert>}
                </form>
            </Dialog>
        </section>
    );
}

export default function StudentGraduationPlanSection() {
    const { student } = useOutletContext();
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);
    const retry = useCallback(() => setReloadKey((value) => value + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setState({ status: "loading" });
            try {
                const { data } = await axiosClient.get(`/graduation-plans/students/${student._id}`, { signal: controller.signal });
                setState({ status: "ready", plan: data.plan });
            } catch (error) {
                if (controller.signal.aborted) return;
                if (error.response?.status === 404) setState({ status: "empty" });
                else setState({ status: "error", message: requestError(error, "We could not load this student's graduation plan.") });
            }
        }
        load();
        return () => controller.abort();
    }, [reloadKey, student._id]);

    return (
        <div className="student-graduation-plan-section">
            {state.status === "loading" && <section className="card"><LoadingState label="Loading graduation plan..." /></section>}
            {state.status === "error" && <section className="card"><ErrorState message={state.message} onRetry={retry} /></section>}
            {state.status === "empty" && (
                <section className="card">
                    <EmptyState
                        icon={GraduationCap}
                        title="No graduation plan yet"
                        description="Start a private draft for this advising student. It remains visible only to you until you submit it for coordinator review."
                        action={<Link className="btn btn-primary" to={`/advisor/graduation-plans/new?studentId=${student._id}`}><Plus size={16} aria-hidden="true" />Start private draft</Link>}
                    />
                </section>
            )}
            {state.status === "ready" && (
                <section className="card graduation-plan-assignments" aria-labelledby="student-graduation-plan-heading">
                    <div className="graduation-plan-term-head">
                        <div><h2 id="student-graduation-plan-heading">Graduation plan</h2><p className="muted">Updated {formatDateTime(state.plan.updatedAt)}</p></div>
                        <span className={statusBadge(state.plan.status)}>{PLAN_STATUS_LABELS[state.plan.status]}</span>
                    </div>
                    <p>{state.plan.entries.length} remaining {state.plan.entries.length === 1 ? "course" : "courses"} assigned.</p>
                    <div className="graduation-plan-actions">
                        <Link className="btn btn-outline-primary" to={`/advisor/graduation-plans/${state.plan._id}`}>Open plan</Link>
                        {state.plan.canEdit && <Link className="btn" to={`/advisor/graduation-plans/${state.plan._id}/edit`}><Pencil size={16} aria-hidden="true" />Edit private draft</Link>}
                    </div>
                </section>
            )}
            <ExitExamRequestPanel student={student} />
        </div>
    );
}
