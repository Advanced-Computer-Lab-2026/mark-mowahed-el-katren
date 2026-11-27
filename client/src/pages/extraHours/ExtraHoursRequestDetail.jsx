import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Alert, Button, EmptyState, ErrorState, FormField, LoadingState, PageHeader, Sheet, SheetSection, useConfirm } from "../../components/ui";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import ExtraHoursPaymentSection from "./ExtraHoursPaymentSection.jsx";
import { ExtraHoursQuote, RequestStatus, dateTime, displayStatus, money } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

export default function ExtraHoursRequestDetail({ workspace = null }) {
    const { requestId } = useParams();
    const { user } = useAuth();
    const { search } = useLocation();
    const confirm = useConfirm();
    const [request, setRequest] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState("");
    const [note, setNote] = useState(""), [choice, setChoice] = useState(""), [busy, setBusy] = useState(false), [fieldError, setFieldError] = useState("");
    const [notice, clearNotice] = useLocationNotice();
    const [success, setSuccess] = useState(""), [reload, setReload] = useState(0);
    const current = useRef(requestId); current.current = requestId;
    const inFlight = useRef(false);
    const student = user.permissionRole === "advising_student";
    const base = workspace ? `${workspace.root}/extra-hours` : student ? "/student/extra-hours" : user.permissionRole === "advisor" ? "/advisor/extra-hours" : "/coordinator/extra-hours";
    useUnsavedChanges(!busy && Boolean(request?.canDecide && note.trim() || request?.canChooseSettlement && choice));
    useEffect(() => {
        const controller = new AbortController();
        setLoading(true); setError(""); setRequest(null); setNote(""); setChoice(""); setSuccess("");
        axiosClient.get(`/extra-hours/requests/${requestId}`, { signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) {
                if (workspace && data.request.student?.id !== workspace.student._id) setError("This request belongs to a different student. Open it from that student record.");
                else setRequest(data.request);
            } })
            .catch((failure) => { if (!controller.signal.aborted) setError(failure.response?.data?.message || "We could not load this request."); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [requestId, reload]);
    // After a payment action: the API's updated request, or a fresh read when the action failed.
    function applyPayment(next, message) {
        if (current.current !== next.id) return;
        clearNotice(); setError(""); setRequest(next); setSuccess(message);
        if (message) window.scrollTo({ top: 0, behavior: "instant" });
    }
    async function refresh() {
        try { const { data } = await axiosClient.get(`/extra-hours/requests/${requestId}`); if (current.current === requestId) { setSuccess(""); clearNotice(); setRequest(data.request); } } catch { /* Keep the current context for retry. */ }
    }
    async function act(action) {
        if (inFlight.current || busy || !request) return;
        if (["approve", "reject"].includes(action) && !note.trim()) { setFieldError("Enter a response note explaining your decision."); document.getElementById("eh-decision-note")?.focus(); return; }
        if (["reject", "withdraw", "settlement", "deferred"].includes(action) && !await confirm({
            title: action === "reject" ? `Reject extra hours for ${request.student?.fullName}?` : action === "withdraw" ? "Withdraw this extra-hours request?" : action === "deferred" ? "Add to your next installment?" : "Confirm settlement option?",
            message: action === "settlement" ? `${choice === "pay_now" ? "Pay Now" : "Next University Installment"} · ${money(request.totalCost)}. This choice cannot be switched. No charge or hours are applied by choosing alone.`
                : action === "deferred" ? `${money(request.totalCost)} will be added to ${request.deferred?.installment?.reference}, due ${dateTime(request.deferred?.installment?.dueDate)}. Nothing is charged now. Your approved hours and courses become active immediately.`
                : "This action is final. A new request can be submitted afterward.",
            confirmLabel: action === "reject" ? "Reject request" : action === "withdraw" ? "Withdraw request" : action === "deferred" ? "Add to installment" : "Confirm choice", danger: !["settlement", "deferred"].includes(action),
        })) return;
        if (inFlight.current) return;
        inFlight.current = true;
        const id = requestId; setBusy(true); setError(""); setSuccess(""); clearNotice();
        try {
            const { data } = action === "withdraw" ? await axiosClient.post(`/extra-hours/requests/${id}/withdraw`, { version: request.version })
                : action === "deferred" ? await axiosClient.post(`/extra-hours/requests/${id}/deferred-confirmation`, { version: request.version })
                : action === "settlement" ? await axiosClient.post(`/extra-hours/requests/${id}/settlement-choice`, { choice, version: request.version })
                    : await axiosClient.put(`/extra-hours/requests/${id}/decision`, { action, responseNote: note, version: request.version });
            if (current.current !== id) return;
            setRequest(data.request); setNote(""); setChoice(""); setSuccess(data.message + (data.notificationWarning ? " Some notifications could not be delivered." : ""));
            window.scrollTo({ top: 0, behavior: "instant" });
        } catch (failure) {
            if (current.current !== id) return;
            setError(failure.response?.data?.message || "We could not save the action. Your entered values have been kept.");
            try { const { data } = await axiosClient.get(`/extra-hours/requests/${id}`); if (current.current === id) setRequest(data.request); } catch { /* Keep the current context for retry. */ }
        } finally { inFlight.current = false; if (current.current === id) setBusy(false); }
    }
    return <section className="extra-hours-page">
        {workspace ? <header className="ui-page-header"><Link className="ui-page-back" to={base + search}><ArrowLeft size={16} aria-hidden="true" /> Back to requests</Link><div className="ui-page-header-row"><h2>Extra-hours request</h2>{request && <RequestStatus status={displayStatus(request)} />}</div></header> : <PageHeader title={request ? `Extra hours · ${request.student?.fullName || "Student"}` : "Extra-hours request"} back={{ to: base + search, label: student ? "Back to my extra hours" : "Back to requests" }} actions={request && <RequestStatus status={displayStatus(request)} />} />}
        {(success || notice) && <Alert tone="success">{success || notice}</Alert>}
        {error && (request ? <Alert tone="error">{error}</Alert> : <ErrorState message={error} onRetry={() => setReload((value) => value + 1)} />)}
        {loading ? <LoadingState label="Loading request..." /> : request && <>
            {/* What happens next comes first, above the record. */}
            {request.settlementNextStep && <Alert tone="warning">{request.settlementNextStep.message}</Alert>}
            {request.settlementOption && <Alert tone="info">Selected: {request.settlementOption === "pay_now" ? "Pay Now" : "Next University Installment"} · {dateTime(request.settlementSelectedAt)}</Alert>}
            {/* One request, so one surface: its parts are sections, not separate cards. */}
            <Sheet>
                <SheetSection title={`${request.academicTerm?.season ?? ""} ${request.academicTerm?.academicYear ?? ""}`.trim() || "Request"}>
                    <div className="eh-request-summary"><p className="muted">{request.student?.studentId} · Advisor: {request.advisor?.fullName} · Submitted {dateTime(request.createdAt)}</p><strong>{money(request.totalCost)} · +{request.totalExtraHours} hours</strong></div>
                    <h3>Advisor reason</h3><p className="extra-hours-note">{request.reason}</p><ExtraHoursQuote quote={request} compact />
                    {request.coordinatorDecision.decision && <Alert tone="info"><strong>Coordinator response</strong><p className="extra-hours-note">{request.coordinatorDecision.responseNote}</p><span>{request.coordinatorDecision.decidedBy?.fullName} · {dateTime(request.coordinatorDecision.decidedAt)}</span></Alert>}
                    {request.financialRecordId && <p><Link className="btn" to={student ? `/student/extra-hours/history/${request.financialRecordId}` : `/staff/extra-hours-financials/${request.financialRecordId}`}>{!student ? "Open financial record" : request.settlementOption === "pay_now" ? "View receipt" : "View installment record"}</Link></p>}
                    {!student && <p><Link to={`${user.permissionRole === "advisor" ? "/advisor" : "/staff"}/students/${request.student?.id}/schedule?academicTermId=${request.academicTerm?.id}`}>Open term schedule</Link></p>}
                </SheetSection>
                {student && request.payment?.canPay && <ExtraHoursPaymentSection request={request} search={search} onChanged={applyPayment} onReload={refresh} />}
                {student && request.deferred && <SheetSection title="Add to next university installment">
                    {request.deferred.installment && <p>Next installment: <strong>{request.deferred.installment.reference}</strong>, due {dateTime(request.deferred.installment.dueDate)}.</p>}
                    <p>Confirming adds {money(request.totalCost)} to that installment and activates your approved hours and courses right away. It is not charged to your wallet or a payment gateway.</p>
                    {request.deferred.blockedReason && <Alert tone="warning">{request.deferred.blockedReason}</Alert>}
                    <Button variant="primary" loading={busy} disabled={!request.deferred.canConfirm} onClick={() => act("deferred")}>Add to my next installment</Button>
                </SheetSection>}
                {request.canDecide && <SheetSection title="Coordinator decision"><form className="eh-section-form" noValidate onSubmit={(event) => { event.preventDefault(); act("approve"); }}>
                    <p className="muted">Approval rechecks eligibility and pricing. The student must settle the charge before hours activate.</p>
                    <FormField label="Response note" required error={fieldError}><textarea id="eh-decision-note" rows={3} maxLength={1000} value={note} disabled={busy} onChange={(event) => { setNote(event.target.value); setFieldError(""); }} /></FormField>
                    {/* Reject is quiet and first, approve is the main action and last. Rejecting still asks first. */}
                    <div className="extra-hours-actions"><Button className="btn-outline-danger" disabled={busy} onClick={() => act("reject")}>Reject request</Button><Button variant="primary" type="submit" loading={busy}>Approve request</Button></div>
                </form></SheetSection>}
                {request.canWithdraw && <SheetSection title="Pending request"><p>You may withdraw this request before the coordinator decides it.</p><Button className="btn-outline-danger" loading={busy} onClick={() => act("withdraw")}>Withdraw request</Button></SheetSection>}
                {request.canChooseSettlement && <SheetSection title="Choose settlement"><p>The confirmed choice cannot be switched. Choosing alone does not charge money or activate extra hours.</p>
                    <fieldset className="extra-hours-fieldset" disabled={busy}><legend>Settlement option</legend><div className="eh-settlement-options">
                        {[ ["pay_now", "Pay Now", "Payment must succeed before hours activate."], ["deferred_installment", "Next University Installment", "The installment charge must be confirmed before hours activate."] ].map(([value, label, description]) => <label className={`eh-settlement-option ${choice === value ? "is-selected" : ""}`} key={value}><input type="radio" name="settlementChoice" value={value} checked={choice === value} onChange={() => setChoice(value)} /><span><strong>{label}</strong><small>{description}</small></span></label>)}
                    </div></fieldset><Button variant="primary" loading={busy} disabled={!choice} onClick={() => act("settlement")}>Confirm settlement option</Button>
                </SheetSection>}
                <details className="ui-sheet-section eh-history"><summary>Request history</summary><ol className="extra-hours-history">{request.history.map((event) => <li key={event.id}><RequestStatus status={event.action.startsWith("payment_") ? event.action : event.toStatus} /><p>{event.actor?.fullName || "System"} · {dateTime(event.at)}</p>{event.note && <p className="extra-hours-note">{event.note}</p>}</li>)}</ol></details>
            </Sheet>
        </>}
    </section>;
}
