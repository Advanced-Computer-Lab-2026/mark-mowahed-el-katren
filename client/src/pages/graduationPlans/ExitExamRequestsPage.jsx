import { useCallback, useEffect, useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check, ClipboardList, X } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import SectionTabs from "../../components/patterns/SectionTabs.jsx";
import { Alert, Button, EmptyState, ErrorState, FormField, LoadingState, PageHeader, useConfirm } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import {
    EXIT_EXAM_STATUS_LABELS,
    formatDateTime,
    requestError,
    statusBadge,
} from "./graduationPlansShared.js";
import "./GraduationPlans.css";

function DateFilter({ label, value, onChange }) {
    const id = useId();
    return <div className="list-filter"><label htmlFor={id}>{label}</label><input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} /></div>;
}

function ExitExamList() {
    const navigate = useNavigate();
    const query = useListQuery({
        filterKeys: ["status", "advisor", "submittedFrom", "submittedTo"],
        load: async (params, signal) => (await axiosClient.get("/exit-exam-requests", { params, signal })).data.requests,
    });
    const [advisors, setAdvisors] = useState([]);

    useEffect(() => {
        const controller = new AbortController();
        axiosClient.get("/exit-exam-requests", { signal: controller.signal }).then(({ data }) => {
            const unique = new Map(data.requests.map((request) => [request.advisor._id, request.advisor.fullName]));
            setAdvisors([...unique].sort((left, right) => left[1].localeCompare(right[1])));
        }).catch(() => {});
        return () => controller.abort();
    }, []);

    const rows = query.rows;
    const resultLabel = query.initialLoading ? "Loading..." : query.refreshing ? "Updating..." : rows ? `${rows.length} ${rows.length === 1 ? "request" : "requests"}${query.activeCount ? " match" : ""}` : "";

    return <>
        <ListToolbar query={query} searchLabel="Search by student ID, Advisor, GUC email or course code" resultLabel={resultLabel}>
            <FilterSelect label="Status" value={query.filters.status} onChange={(value) => query.setFilter("status", value)}>
                <option value="">All statuses</option>
                <option value="pending">Awaiting Coordinator</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
            </FilterSelect>
            <FilterSelect label="Advisor" value={query.filters.advisor} onChange={(value) => query.setFilter("advisor", value)}>
                <option value="">All Advisors</option>
                {advisors.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </FilterSelect>
            <DateFilter label="Submitted from" value={query.filters.submittedFrom} onChange={(value) => query.setFilter("submittedFrom", value)} />
            <DateFilter label="Submitted to" value={query.filters.submittedTo} onChange={(value) => query.setFilter("submittedTo", value)} />
        </ListToolbar>
        {query.error && rows && <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>{query.error} The list below may be out of date.</Alert>}
        {query.initialLoading ? <LoadingState label="Loading exit-exam requests..." /> : !rows ? <ErrorState message={query.error} onRetry={query.retry} /> : rows.length === 0 ? (
            <section className="card">{query.activeCount
                ? <EmptyState icon={ClipboardList} title="No exit-exam requests match" description="Clear a filter or change your search." action={<Button onClick={query.clear}>Clear all</Button>} />
                : <EmptyState icon={ClipboardList} title="No exit-exam requests yet" description="Requests submitted by Advisors appear here for a Coordinator decision." />}</section>
        ) : (
            <div className={`card graduation-plans-table-wrap ${query.refreshing ? "is-refreshing" : ""}`} aria-busy={query.refreshing}>
                <table className="table graduation-plans-table">
                    <thead><tr><th>Student</th><th>Course</th><th>Advisor</th><th>Status</th><th>Submitted</th></tr></thead>
                    <tbody>{rows.map((request) => <tr key={request._id} onClick={(event) => { if (!event.target.closest("a, button")) navigate(`/coordinator/graduation-plans/exit-exams/${request._id}${query.search}`); }}>
                        <td className="graduation-plan-student"><Link to={`/coordinator/graduation-plans/exit-exams/${request._id}${query.search}`}>{request.student.fullName}</Link><small>{request.student.studentId} · {request.student.email}</small></td>
                        <td><strong>{request.courseCode}</strong><small>{request.courseTitle}</small></td>
                        <td>{request.advisor.fullName}<small>{request.advisor.email}</small></td>
                        <td><span className={statusBadge(request.status)}>{EXIT_EXAM_STATUS_LABELS[request.status]}</span></td>
                        <td>{formatDateTime(request.submittedAt)}</td>
                    </tr>)}</tbody>
                </table>
            </div>
        )}
    </>;
}

function ExitExamDetail({ requestId }) {
    const navigate = useNavigate();
    const confirm = useConfirm();
    const [state, setState] = useState({ status: "loading" });
    const [responseNote, setResponseNote] = useState("");
    const [noteError, setNoteError] = useState("");
    const [action, setAction] = useState("");
    const [actionError, setActionError] = useState("");
    const [actionWarning, setActionWarning] = useState("");
    const [success, setSuccess] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const retry = useCallback(() => setReloadKey((value) => value + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setState({ status: "loading" });
            try {
                const { data } = await axiosClient.get(`/exit-exam-requests/${requestId}`, { signal: controller.signal });
                setState({ status: "ready", request: data.request });
            } catch (error) {
                if (!controller.signal.aborted) setState({ status: "error", message: requestError(error, "We could not load this exit-exam request."), retry: error.response?.status !== 404 });
            }
        }
        load();
        return () => controller.abort();
    }, [reloadKey, requestId]);

    async function decide(decision) {
        const note = responseNote.trim();
        if (note.length < 5) {
            setNoteError("Provide a response note of at least 5 characters.");
            return;
        }
        if (decision === "rejected") {
            const approved = await confirm({
                title: "Reject this exit-exam request?",
                message: "The Advisor must place the failed course in a valid graduation-plan term before submitting the plan.",
                confirmLabel: "Reject request",
                danger: true,
            });
            if (!approved) return;
        }
        setAction(decision);
        setActionError("");
        setActionWarning("");
        setSuccess("");
        try {
            const { data } = await axiosClient.post(`/exit-exam-requests/${requestId}/decision`, {
                decision,
                responseNote: note,
                expectedUpdatedAt: state.request.updatedAt,
            });
            setState({ status: "ready", request: data.request });
            setSuccess(data.message);
            if (data.notificationWarning) setActionWarning(data.notificationWarning);
        } catch (error) {
            setActionError(requestError(error, "We could not save this exit-exam decision."));
            retry();
        } finally {
            setAction("");
        }
    }

    const back = { to: "/coordinator/graduation-plans/exit-exams", label: "Back to exit-exam requests" };
    if (state.status === "loading") return <><PageHeader title="Exit-exam request" back={back} /><LoadingState label="Loading exit-exam request..." /></>;
    if (state.status === "error") return <><PageHeader title="Exit-exam request" back={back} /><ErrorState message={state.message} onRetry={state.retry ? retry : undefined} /></>;
    const { request } = state;
    return <>
        <PageHeader title="Exit-exam request" back={back} actions={<span className={statusBadge(request.status)}>{EXIT_EXAM_STATUS_LABELS[request.status]}</span>} />
        {success && <Alert tone="success" onDismiss={() => setSuccess("")}>{success}</Alert>}
        {actionError && <Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}
        {actionWarning && <Alert tone="warning" onDismiss={() => setActionWarning("")}>{actionWarning}</Alert>}
        <section className="card graduation-plan-assignments">
            <dl className="exit-exam-detail-grid">
                <div><dt>Student</dt><dd><strong>{request.student.fullName}</strong><br />{request.student.studentId} · {request.student.email}</dd></div>
                <div><dt>Advisor</dt><dd><strong>{request.advisor.fullName}</strong><br />{request.advisor.email}</dd></div>
                <div><dt>Failed course</dt><dd><strong>{request.courseCode}</strong><br />{request.courseTitle}</dd></div>
                <div><dt>Submitted</dt><dd>{formatDateTime(request.submittedAt)}</dd></div>
            </dl>
            <h2>Why the course cannot be placed</h2>
            <p>{request.reason}</p>
            {request.responseNote && <Alert tone={request.status === "approved" ? "success" : "warning"}><strong>Coordinator response:</strong> {request.responseNote}</Alert>}
        </section>
        {request.status === "pending" && <section className="card graduation-plan-decision">
            <h2>Coordinator decision</h2>
            <form noValidate onSubmit={(event) => event.preventDefault()}>
                <FormField label="Response note" required error={noteError} description="The student and Advisor receive this response.">
                    <textarea maxLength={1000} value={responseNote} onChange={(event) => { setResponseNote(event.target.value); if (noteError) setNoteError(""); }} />
                </FormField>
                <div className="graduation-plan-actions">
                    <Button variant="primary" icon={Check} loading={action === "approved"} disabled={Boolean(action) && action !== "approved"} onClick={() => decide("approved")}>Approve exit exam</Button>
                    <Button variant="danger" icon={X} loading={action === "rejected"} disabled={Boolean(action) && action !== "rejected"} onClick={() => decide("rejected")}>Reject request</Button>
                </div>
            </form>
        </section>}
    </>;
}

export default function ExitExamRequestsPage() {
    const { requestId } = useParams();
    return (
        <div className="graduation-plans-page">
            {!requestId && <PageHeader title="Graduation plans" description="Decide exit-exam requests before reviewing plans that depend on them." />}
            {!requestId && <SectionTabs label="Graduation work" items={[
                { to: "/coordinator/graduation-plans", label: "Plans", end: true },
                { to: "/coordinator/graduation-plans/exit-exams", label: "Exit exams" },
            ]} />}
            {requestId ? <ExitExamDetail requestId={requestId} /> : <ExitExamList />}
        </div>
    );
}
