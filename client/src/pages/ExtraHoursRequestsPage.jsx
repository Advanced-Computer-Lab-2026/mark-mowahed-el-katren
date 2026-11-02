import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, FileClock, Plus, Search } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import axiosClient from "../api/axiosClient.js";
import Dialog, { ConfirmDialog } from "../components/Dialog.jsx";
import useUnsavedChanges from "../components/useUnsavedChanges.jsx";
import ExtraHoursRequestForm from "./ExtraHoursRequestForm.jsx";
import { EXTRA_HOURS_LABELS, ExtraHoursQuote, RequestStatus, dateTime, money } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

export default function ExtraHoursRequestsPage({ createMode = false }) {
    const { requestId } = useParams();
    const { user } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const search = createMode ? (location.state?.fromSearch || "") : params.toString();
    const listParams = new URLSearchParams(search);
    const base = user.permissionRole === "advisor" ? "/advisor/extra-hours" : "/coordinator/extra-hours";
    const returnTo = base + (search ? `?${search}` : "");
    const [list, setList] = useState(null);
    const [request, setRequest] = useState(null);
    const [loading, setLoading] = useState(true);
    const [detailLoading, setDetailLoading] = useState(false);
    const [error, setError] = useState("");
    const [listError, setListError] = useState("");
    const [success, setSuccess] = useState("");
    const [busy, setBusy] = useState(false);
    const [decision, setDecision] = useState(null);
    const [note, setNote] = useState("");
    const [noteError, setNoteError] = useState("");
    const [confirmWithdraw, setConfirmWithdraw] = useState(false);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [reload, setReload] = useState(0);
    const view = useRef(requestId);
    view.current = requestId;
    const formId = useId();
    const guard = useUnsavedChanges(Boolean(decision && note.trim()), busy);

    useEffect(() => {
        let cancelled = false;
        setLoading(true); setListError("");
        axiosClient.get(`/extra-hours/requests?${search}`)
            .then(({ data }) => { if (!cancelled) setList(data); })
            .catch((failure) => { if (!cancelled) setListError(failure.response?.data?.message || "Requests could not be loaded. Please retry."); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [search, reload]);
    useEffect(() => {
        let cancelled = false;
        view.current = requestId;
        setError(""); setRequest(null); setBusy(false); setDecision(null); setNote(""); setNoteError("");
        setHistoryOpen(false); setConfirmWithdraw(false); setSuccess(location.state?.message || "");
        if (!requestId) { setDetailLoading(false); return; }
        setDetailLoading(true);
        axiosClient.get(`/extra-hours/requests/${requestId}`)
            .then(({ data }) => { if (!cancelled) setRequest(data.request); })
            .catch((failure) => { if (!cancelled) setError(failure.response?.data?.message || "This request could not be loaded."); })
            .finally(() => { if (!cancelled) setDetailLoading(false); });
        return () => { cancelled = true; if (view.current === requestId) view.current = null; };
    }, [requestId, location.key]);

    async function act(action) {
        if (busy || !request) return;
        if (action !== "withdraw" && !note.trim()) { setNoteError("Enter a response note explaining your decision."); return; }
        const id = requestId;
        setBusy(true); setError(""); setSuccess(""); setNoteError("");
        try {
            const response = action === "withdraw"
                ? await axiosClient.post(`/extra-hours/requests/${id}/withdraw`, { version: request.version })
                : await axiosClient.put(`/extra-hours/requests/${id}/decision`, { action, responseNote: note, version: request.version });
            if (view.current !== id) return;
            guard.markSaved();
            setRequest(response.data.request); setDecision(null); setConfirmWithdraw(false); setNote("");
            setSuccess(response.data.message + (response.data.notificationWarning ? " Some notifications could not be delivered." : ""));
            setReload((value) => value + 1);
        } catch (failure) {
            if (view.current !== id) return;
            setError(failure.response?.data?.message || "The action could not be saved. Your note has been kept; please retry.");
            setConfirmWithdraw(false);
            try { const response = await axiosClient.get(`/extra-hours/requests/${id}`); if (view.current === id) setRequest(response.data.request); } catch { /* Preserve entered note and existing context. */ }
        } finally { if (view.current === id) setBusy(false); }
    }
    function searchRequests(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const next = {};
        if (form.get("studentId").trim()) next.studentId = form.get("studentId").trim();
        if (form.get("status")) next.status = form.get("status");
        setSuccess(""); setParams(next);
    }
    function closeDecision() { guard.requestLeave(() => { setDecision(null); setNote(""); setNoteError(""); }); }
    const closeDetails = () => guard.requestLeave(() => navigate(returnTo));

    return <section className="extra-hours-page">
        <Link className="eh-back" to={user.permissionRole === "advisor" ? "/advisor" : "/coordinator"}><ArrowLeft size={15} /> Dashboard</Link>
        <header className="extra-hours-heading"><div><span className="eh-eyebrow">Advising operations</span><h1>Extra-hours requests</h1>
            <p className="muted">{user.permissionRole === "advisor" ? "Manage extra-hour approvals for your assigned students." : "Review eligibility, confirm costs, and keep requests moving."}</p></div>
            {user.permissionRole === "advisor" && <Link className="btn btn-primary" to={`${base}/new`} state={{ fromSearch: search }}><Plus size={16} /> New request</Link>}
        </header>
        {!requestId && success && <div className="extra-hours-message extra-hours-success" role="status">{success}</div>}
        <section className="card eh-queue" aria-label="Extra-hours request queue">
            <form key={search} className="eh-toolbar" onSubmit={searchRequests} aria-label="Search requests">
                <label className="eh-search">Student ID<div className="eh-search-input"><Search size={17} aria-hidden="true" /><input name="studentId" type="search" maxLength={100} placeholder="Search student ID…" defaultValue={listParams.get("studentId") || ""} /></div></label>
                <label className="eh-status-filter">Status<select name="status" defaultValue={listParams.get("status") || ""}><option value="">All statuses</option>{Object.entries(EXTRA_HOURS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <div className="extra-hours-actions"><button type="submit" className="btn btn-primary" disabled={loading}>Search</button>{search && <button type="button" className="btn" onClick={() => setParams({})}>Clear</button>}</div>
            </form>
            <div className="eh-queue-caption"><strong>Request queue</strong><span>{list ? `${list.pagination.total} ${list.pagination.total === 1 ? "request" : "requests"}` : "Loading…"}</span></div>
            {listError ? <div className="extra-hours-message extra-hours-error" role="alert">{listError} <button className="btn" type="button" onClick={() => setReload((value) => value + 1)}>Retry</button></div>
                : loading ? <div className="eh-empty" role="status">Loading requests…</div>
                : list?.records.length ? <div className="extra-hours-table-wrap"><table className="table eh-request-table">
                    <thead><tr><th scope="col">Student / advisor</th><th scope="col">Term</th><th scope="col">Extra hours</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
                    <tbody>{list.records.map((row) => <tr key={row.id}>
                        <td><strong>{row.student?.fullName || "Student unavailable"}</strong><span className="eh-cell-meta">{row.student?.studentId} · {row.advisor?.fullName}</span></td>
                        <td>{row.academicTerm?.season}<span className="eh-cell-meta">{row.academicTerm?.academicYear}</span></td>
                        <td>+{row.totalExtraHours} <span className="muted">hours</span></td><td className="eh-money">{money(row.totalCost)}</td>
                        <td><RequestStatus status={row.status} /></td><td><Link className="btn" to={`${base}/${row.id}${search ? `?${search}` : ""}`}>Review request</Link></td>
                    </tr>)}</tbody>
                </table></div> : <div className="eh-empty"><FileClock size={30} aria-hidden="true" /><h2>{search ? "No matching requests" : "No requests yet"}</h2>
                    <p>{search ? "Try another student ID or clear the status filter." : user.permissionRole === "advisor" ? "Submit an extra-hours request when a student's draft needs more hours." : "Requests from advisors will appear here, ready for your review."}</p>
                    {search && <button className="btn" type="button" onClick={() => setParams({})}>Clear filters</button>}
                </div>}
            {list && list.pagination.total > 0 && <footer className="eh-pagination"><span>Page {list.pagination.page} of {Math.max(1, list.pagination.totalPages)}</span>
                <div className="extra-hours-actions"><button type="button" className="btn" disabled={loading || list.pagination.page <= 1} onClick={() => setParams({ ...Object.fromEntries(listParams), page: String(list.pagination.page - 1) })}>Previous</button>
                    <button type="button" className="btn" disabled={loading || list.pagination.page >= list.pagination.totalPages} onClick={() => setParams({ ...Object.fromEntries(listParams), page: String(list.pagination.page + 1) })}>Next</button></div>
            </footer>}
        </section>
        <Dialog open={Boolean(requestId)} wide title="Extra-hours request" description="Review the request, its eligibility and itemized charge." onClose={closeDetails} busy={busy}
            footer={<><button className="btn" type="button" disabled={busy} onClick={closeDetails}>Close</button>
                {request?.canWithdraw && <button type="button" className="btn btn-danger" disabled={busy} onClick={() => setConfirmWithdraw(true)}>Withdraw request</button>}
                {request?.canDecide && <><button className="btn btn-danger" type="button" disabled={busy} onClick={() => setDecision("reject")}>Reject</button>
                    <button className="btn btn-primary" type="button" disabled={busy} onClick={() => setDecision("approve")}>Approve request</button></>}
            </>}>
            <div className="eh-dialog-content">
                {error && !decision && <div className="extra-hours-message extra-hours-error" role="alert">{error}</div>}
                {success && <div className="extra-hours-message extra-hours-success" role="status">{success}</div>}
                {detailLoading ? <p role="status">Loading request details…</p> : request && <>
                    <div className="eh-request-summary"><div><h3>{request.student?.fullName || "Student unavailable"}</h3><p className="muted">{request.student?.studentId} · {request.academicTerm?.season} {request.academicTerm?.academicYear}</p><RequestStatus status={request.status} /></div>
                        <div className="eh-price"><strong>{money(request.totalCost)}</strong><span>+{request.totalExtraHours} requested hours</span></div></div>
                    <div className="eh-detail-meta"><span>Advisor: <strong>{request.advisor?.fullName}</strong></span><span>Submitted {dateTime(request.createdAt)}</span>
                        <button className="btn" type="button" onClick={() => setHistoryOpen(true)}><FileClock size={15} /> View history</button></div>
                    <div className="eh-reason"><span className="eh-eyebrow">Advisor reason</span><p className="extra-hours-note">{request.reason}</p></div>
                    <ExtraHoursQuote quote={request} compact />
                    {request.coordinatorDecision.decision && <div className="extra-hours-message"><strong>Coordinator response</strong><p className="extra-hours-note">{request.coordinatorDecision.responseNote}</p><small className="muted">{request.coordinatorDecision.decidedBy?.fullName} · {dateTime(request.coordinatorDecision.decidedAt)}</small></div>}
                    {request.status === "awaiting_payment_choice" && <div className="extra-hours-message">Approval recorded. Hours and courses remain inactive until the student confirms settlement.</div>}
                    <div className="eh-detail-meta"><span className="mono">ID: {request.id}</span>{request.student && request.academicTerm && <Link to={`/staff/student-schedules/${request.student.id}?academicTermId=${request.academicTerm.id}`}>Open term schedule →</Link>}</div>
                </>}
            </div>
        </Dialog>
        <Dialog open={Boolean(decision)} title={decision === "approve" ? "Approve extra hours?" : "Reject this request?"} busy={busy} onClose={closeDecision}
            description={decision === "approve" ? "Eligibility and pricing will be checked again. Approval does not activate hours." : "The advisor and student will be notified of your decision."}
            footer={<><button type="button" className="btn" disabled={busy} onClick={closeDecision}>Cancel</button><button type="submit" form={formId} className={`btn ${decision === "approve" ? "btn-primary" : "btn-danger"}`} disabled={busy || !request?.canDecide}>{busy ? "Saving…" : decision === "approve" ? "Confirm approval" : "Reject request"}</button></>}>
            {error && <div className="extra-hours-message extra-hours-error" role="alert">{error}</div>}
            <form id={formId} className="eh-dialog-content" onSubmit={(event) => { event.preventDefault(); act(decision); }}>
                <label className="eh-field">Response note <span className="muted">Required · explain your decision</span><textarea data-autofocus required maxLength={1000} rows={4} disabled={busy} value={note} aria-invalid={Boolean(noteError)} aria-describedby={noteError ? `${formId}-error` : undefined} onChange={(event) => { setNote(event.target.value); setNoteError(""); }} /></label>
                {noteError && <p id={`${formId}-error`} className="field-error" role="alert">{noteError}</p>}
            </form>
        </Dialog>
        <ConfirmDialog open={confirmWithdraw} title="Withdraw this request?" confirmLabel="Confirm withdrawal" busy={busy} onClose={() => setConfirmWithdraw(false)} onConfirm={() => act("withdraw")}>
            <p>This pending request will be withdrawn. You can submit a new request afterward.</p>
        </ConfirmDialog>
        <Dialog open={historyOpen} title="Request history" onClose={() => setHistoryOpen(false)} footer={<button className="btn" onClick={() => setHistoryOpen(false)}>Close history</button>}>
            <ol className="extra-hours-history">{request?.history.map((event) => <li key={event.id}><RequestStatus status={event.toStatus} /><p>{event.actor?.fullName || "System"} · {dateTime(event.at)}</p>{event.note && <p className="extra-hours-note">{event.note}</p>}</li>)}</ol>
        </Dialog>
        {createMode && <ExtraHoursRequestForm onClose={() => navigate(returnTo)} />}
        {guard.discardDialog}
    </section>;
}
