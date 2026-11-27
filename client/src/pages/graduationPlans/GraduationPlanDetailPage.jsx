import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check, Pencil, Send, Trash2, X } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Alert, Button, ErrorState, FormField, LoadingState, PageHeader, useConfirm, recordTitle } from "../../components/ui";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import GraduationPlanView from "./GraduationPlanView.jsx";
import { planBasePath, requestError } from "./graduationPlansShared.js";
import "./GraduationPlans.css";

export default function GraduationPlanDetailPage() {
    const { planId } = useParams();
    const { user } = useAuth();
    const coordinator = user.permissionRole === "coordinator";
    const basePath = planBasePath(user.permissionRole);
    const navigate = useNavigate();
    const confirm = useConfirm();
    const [notice, dismissNotice] = useLocationNotice();
    const [state, setState] = useState({ status: "loading" });
    const [action, setAction] = useState("");
    const [actionError, setActionError] = useState("");
    const [actionWarning, setActionWarning] = useState("");
    const [success, setSuccess] = useState("");
    const [responseNote, setResponseNote] = useState("");
    const [noteError, setNoteError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const retry = useCallback(() => setReloadKey((value) => value + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setState({ status: "loading" });
            try {
                const { data } = await axiosClient.get(`/graduation-plans/${planId}`, { signal: controller.signal });
                setState({ status: "ready", plan: data.plan });
            } catch (error) {
                if (!controller.signal.aborted) setState({ status: "error", message: requestError(error, "We could not load this graduation plan."), retry: error.response?.status !== 404 });
            }
        }
        load();
        return () => controller.abort();
    }, [planId, reloadKey]);

    async function submitPlan() {
        setAction("submit");
        setActionError("");
        setActionWarning("");
        setSuccess("");
        try {
            const { data } = await axiosClient.post(`/graduation-plans/${planId}/submit`, { expectedUpdatedAt: state.plan.updatedAt });
            setState({ status: "ready", plan: data.plan });
            setSuccess(data.message);
            if (data.notificationWarning) setActionWarning(data.notificationWarning);
        } catch (error) {
            setActionError(requestError(error, "We could not submit this graduation plan."));
            retry();
        } finally {
            setAction("");
        }
    }

    async function deletePlan() {
        const approved = await confirm({
            title: "Delete private graduation-plan draft?",
            message: `The private draft for ${state.plan.student.fullName} will be permanently removed.`,
            confirmLabel: "Delete draft",
            danger: true,
        });
        if (!approved) return;
        setAction("delete");
        setActionError("");
        try {
            const { data } = await axiosClient.delete(`/graduation-plans/${planId}`, { params: { expectedUpdatedAt: state.plan.updatedAt } });
            navigate(basePath, { state: { notice: data.message } });
        } catch (error) {
            setActionError(requestError(error, "We could not delete this graduation-plan draft."));
            setAction("");
            retry();
        }
    }

    async function decide(decision) {
        const note = responseNote.trim();
        if (note.length < 5) {
            setNoteError("Provide a response note of at least 5 characters.");
            return;
        }
        if (decision === "rejected") {
            const approved = await confirm({
                title: "Return this graduation plan?",
                message: "The plan will become a private draft visible only to its creating advisor until it is corrected and resubmitted.",
                confirmLabel: "Return as draft",
                danger: true,
            });
            if (!approved) return;
        }
        setAction(decision);
        setActionError("");
        setActionWarning("");
        setSuccess("");
        setNoteError("");
        try {
            const { data } = await axiosClient.post(`/graduation-plans/${planId}/decision`, {
                decision,
                responseNote: note,
                expectedUpdatedAt: state.plan.updatedAt,
            });
            if (decision === "rejected") {
                navigate(basePath, {
                    state: {
                        notice: data.notificationWarning
                            ? `${data.message} ${data.notificationWarning}`
                            : data.message,
                    },
                });
                return;
            }
            setState({ status: "ready", plan: data.plan });
            setSuccess(data.message);
            if (data.notificationWarning) setActionWarning(data.notificationWarning);
        } catch (error) {
            setActionError(requestError(error, "We could not save this graduation-plan decision."));
            retry();
        } finally {
            setAction("");
        }
    }

    const back = { to: basePath, label: "Back to graduation plans" };
    if (state.status === "loading") return <div className="graduation-plan-detail"><PageHeader title="Graduation plan" back={back} /><LoadingState label="Loading graduation plan..." /></div>;
    if (state.status === "error") return <div className="graduation-plan-detail"><PageHeader title={recordTitle("Graduation plan", state.message)} back={back} /><ErrorState message={state.message} onRetry={state.retry ? retry : undefined} /></div>;

    const { plan } = state;
    const editable = !coordinator && plan.canEdit;
    return (
        <div className="graduation-plan-detail">
            <PageHeader
                title={`Graduation plan · ${plan.student.fullName}`}
                back={back}
                actions={<>
                    {editable && <Button variant="outline-danger" icon={Trash2} loading={action === "delete"} disabled={Boolean(action) && action !== "delete"} onClick={deletePlan}>Delete draft</Button>}
                    <Link className="btn" to={coordinator ? `/staff/students/${plan.student._id}` : `/advisor/students/${plan.student._id}/graduation-plan`}>Open student record</Link>
                    {editable && <Link className="btn btn-outline-primary" to={`/advisor/graduation-plans/${plan._id}/edit`}><Pencil size={16} aria-hidden="true" />Edit draft</Link>}
                </>}
            />
            {notice && <Alert tone="success" onDismiss={dismissNotice}>{notice}</Alert>}
            {success && <Alert tone="success" onDismiss={() => setSuccess("")}>{success}</Alert>}
            {actionError && <Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}
            {actionWarning && <Alert tone="warning" onDismiss={() => setActionWarning("")}>{actionWarning}</Alert>}
            <GraduationPlanView plan={plan} />

            {editable && (
                <section className="card graduation-plan-decision" aria-labelledby="graduation-submit-heading">
                    <h2 id="graduation-submit-heading">Submission check</h2>
                    {plan.submissionIssues.length > 0 ? <>
                        <p>Resolve these items before the plan can be submitted:</p>
                        <ul className="graduation-plan-issues">{plan.submissionIssues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
                    </> : <>
                        <Alert tone="success">Every remaining course is assigned, prerequisites and seasons are ordered correctly, and each term is within its credit-hour limit.</Alert>
                        <Button variant="primary" icon={Send} loading={action === "submit"} disabled={Boolean(action) && action !== "submit"} onClick={submitPlan}>Submit for coordinator review</Button>
                    </>}
                </section>
            )}

            {coordinator && plan.status === "submitted" && (
                <section className="card graduation-plan-decision" aria-labelledby="graduation-decision-heading">
                    <h2 id="graduation-decision-heading">Coordinator decision</h2>
                    <form noValidate onSubmit={(event) => event.preventDefault()}>
                        <FormField label="Response note" required error={noteError} description="The student and the creating advisor receive this response.">
                            <textarea maxLength={1000} value={responseNote} onChange={(event) => { setResponseNote(event.target.value); if (noteError) setNoteError(""); }} />
                        </FormField>
                        <div className="graduation-plan-actions">
                            <Button variant="outline-danger" icon={X} loading={action === "rejected"} disabled={Boolean(action) && action !== "rejected"} onClick={() => decide("rejected")}>Return for changes</Button>
                            <Button variant="primary" icon={Check} loading={action === "accepted"} disabled={Boolean(action) && action !== "accepted"} onClick={() => decide("accepted")}>Accept plan</Button>
                        </div>
                    </form>
                </section>
            )}
        </div>
    );
}
