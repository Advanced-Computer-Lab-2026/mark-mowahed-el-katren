import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, CreditCard, FileClock, WalletCards } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import Dialog from "../components/Dialog.jsx";
import useUnsavedChanges from "../components/useUnsavedChanges.jsx";
import { ExtraHoursQuote, RequestStatus, dateTime, money } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

const optionLabel = (option) => option === "pay_now" ? "Pay Now" : "Next University Installment";
const methodLabel = (method) => ({ wallet: "Wallet", gateway: "Payment gateway", installment_ledger: "University installment" }[method] || "—");

export default function StudentExtraHoursPage() {
    const { requestId } = useParams();
    const [params, setParams] = useSearchParams();
    const location = useLocation();
    const navigate = useNavigate();
    const tab = params.get("tab") === "history" ? "history" : "requests";
    const page = params.get("page") || "1";
    const returnTo = "/student/extra-hours" + (params.toString() ? `?${params}` : "");
    const [list, setList] = useState(null);
    const [loading, setLoading] = useState(true);
    const [listError, setListError] = useState("");
    const [request, setRequest] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [choice, setChoice] = useState("");
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [record, setRecord] = useState(null);
    const [reload, setReload] = useState(0);
    const current = useRef(requestId);
    current.current = requestId;
    const guard = useUnsavedChanges(Boolean(choice && request?.canChooseSettlement), busy);

    useEffect(() => {
        let cancelled = false;
        setLoading(true); setList(null); setListError(""); setRecord(null);
        const endpoint = tab === "history" ? "/extra-hours/financial-records/me" : "/extra-hours/requests/me";
        axiosClient.get(endpoint, { params: { page, limit: 25 } })
            .then(({ data }) => { if (!cancelled) setList(data); })
            .catch((failure) => { if (!cancelled) setListError(failure.response?.data?.message || "Could not load your extra-hours records. Please retry."); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [tab, page, reload]);
    useEffect(() => {
        let cancelled = false;
        current.current = requestId;
        setRequest(null); setChoice(""); setError(""); setSuccess(""); setBusy(false); setConfirmOpen(false);
        if (!requestId) { setDetailLoading(false); return; }
        setDetailLoading(true);
        axiosClient.get(`/extra-hours/requests/${requestId}`)
            .then(({ data }) => { if (!cancelled) { setRequest(data.request); setChoice(data.request.settlementOption || ""); } })
            .catch((failure) => { if (!cancelled) setError(failure.response?.data?.message || "Could not open this request."); })
            .finally(() => { if (!cancelled) setDetailLoading(false); });
        return () => { cancelled = true; if (current.current === requestId) current.current = null; };
    }, [requestId, location.key]);

    async function confirmChoice() {
        if (busy || !choice || !request?.canChooseSettlement) return;
        const id = requestId;
        setBusy(true); setError("");
        try {
            const { data } = await axiosClient.post(`/extra-hours/requests/${id}/settlement-choice`, { choice, version: request.version });
            if (current.current !== id) return;
            guard.markSaved(); setRequest(data.request); setChoice(data.request.settlementOption); setConfirmOpen(false);
            setSuccess(data.message + (data.notificationWarning ? " Some notifications could not be delivered." : ""));
            setReload((value) => value + 1);
        } catch (failure) {
            if (current.current !== id) return;
            setError(failure.response?.data?.message || "Your choice could not be saved. It has been kept so you can retry.");
            try {
                const { data } = await axiosClient.get(`/extra-hours/requests/${id}`);
                if (current.current === id) { setRequest(data.request); if (!data.request.canChooseSettlement) setConfirmOpen(false); }
            } catch { /* Keep the current context and selected option for recovery. */ }
        } finally { if (current.current === id) setBusy(false); }
    }

    return <section className="extra-hours-page">
        <Link className="eh-back" to="/student"><ArrowLeft size={15} /> Back to my schedule</Link>
        <header className="extra-hours-heading"><div><span className="eh-eyebrow">Advising · Extra hours</span><h1>My extra hours</h1>
            <p className="muted">Choose how to settle an approved request and review your financial history.</p></div>
            <Link className="btn" to="/student/wallet"><WalletCards size={16} /> My wallet</Link>
        </header>
        <div className="eh-tabs" role="tablist" aria-label="Extra-hours views" onKeyDown={(event) => {
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === "Home" ? "requests" : event.key === "End" ? "history" : tab === "requests" ? "history" : "requests";
            setParams(next === "history" ? { tab: "history" } : {});
            document.getElementById(next === "history" ? "eh-history-tab" : "eh-requests-tab").focus();
        }}>
            <button type="button" role="tab" id="eh-requests-tab" aria-controls="eh-student-panel" aria-selected={tab === "requests"} tabIndex={tab === "requests" ? 0 : -1} className={tab === "requests" ? "is-current" : ""} onClick={() => setParams({})}>Approved requests</button>
            <button type="button" role="tab" id="eh-history-tab" aria-controls="eh-student-panel" aria-selected={tab === "history"} tabIndex={tab === "history" ? 0 : -1} className={tab === "history" ? "is-current" : ""} onClick={() => setParams({ tab: "history" })}>Financial history</button>
        </div>
        <section id="eh-student-panel" role="tabpanel" aria-labelledby={tab === "history" ? "eh-history-tab" : "eh-requests-tab"} className="card eh-queue">
            <div className="eh-queue-caption"><strong>{tab === "history" ? "Payments and deferred charges" : "Coordinator-approved requests"}</strong><span>{list ? `${list.pagination.total} records` : "Loading…"}</span></div>
            {listError ? <div className="extra-hours-message extra-hours-error" role="alert">{listError} <button className="btn" onClick={() => setReload((value) => value + 1)}>Retry</button></div>
                : loading ? <div className="eh-empty" role="status">Loading your records…</div>
                : list?.records.length ? <div className="extra-hours-table-wrap"><table className="table eh-request-table">
                    <thead><tr><th scope="col">Term</th><th scope="col">{tab === "history" ? "Settlement option / reference" : "Extra hours / courses"}</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col">{tab === "history" ? "Confirmed" : "Settlement option"}</th><th scope="col">Action</th></tr></thead>
                    <tbody>{list.records.map((item) => <tr key={item.id}>
                        <td>{item.academicTerm?.season || "Term unavailable"}<span className="eh-cell-meta">{item.academicTerm?.academicYear}</span></td>
                        <td>{tab === "history" ? <>{optionLabel(item.settlementOption)}<span className="eh-cell-meta mono eh-reference">{item.deferredChargeReference || item.transactionReference}</span></>
                            : <><strong>+{item.totalExtraHours} hours</strong><span className="eh-cell-meta">{item.requestedCourses.map((course) => course.canonicalCode).join(", ")}</span></>}</td>
                        <td className="eh-money">{money(tab === "history" ? item.amount : item.totalCost)}</td><td><RequestStatus status={item.status} /></td>
                        <td>{tab === "history" ? dateTime(item.recordedAt) : item.settlementOption ? optionLabel(item.settlementOption) : "Your choice required"}</td>
                        <td>{tab === "history" ? <button className="btn" onClick={() => setRecord(item)}>View record</button>
                            : <Link className={`btn ${item.canChooseSettlement ? "btn-primary" : ""}`} to={`/student/extra-hours/${item.id}${params.toString() ? `?${params}` : ""}`}>{item.canChooseSettlement ? "Choose settlement" : "View request"}</Link>}</td>
                    </tr>)}</tbody>
                </table></div> : <div className="eh-empty"><FileClock size={30} aria-hidden="true" /><h2>{tab === "history" ? "No financial records yet" : "No approved requests yet"}</h2>
                    <p>{tab === "history" ? "Payments and confirmed installment charges will appear here. Choosing an option alone does not create a charge." : "Your coordinator-approved requests will appear here with their itemized cost and settlement options."}</p>
                </div>}
            {list && list.pagination.total > 0 && <footer className="eh-pagination"><span>Page {list.pagination.page} of {Math.max(1, list.pagination.totalPages)}</span><div className="extra-hours-actions">
                <button className="btn" disabled={loading || list.pagination.page <= 1} onClick={() => setParams({ ...(tab === "history" && { tab }), page: String(list.pagination.page - 1) })}>Previous</button>
                <button className="btn" disabled={loading || list.pagination.page >= list.pagination.totalPages} onClick={() => setParams({ ...(tab === "history" && { tab }), page: String(list.pagination.page + 1) })}>Next</button>
            </div></footer>}
        </section>

        <Dialog open={Boolean(requestId)} wide title="My extra-hours request" description="Check the approved charge before choosing how to settle." busy={busy}
            onClose={() => guard.requestLeave(() => navigate(returnTo))} footer={<>
                <button className="btn" disabled={busy} onClick={() => guard.requestLeave(() => navigate(returnTo))}>Close</button>
                {request?.canChooseSettlement && <button className="btn btn-primary" disabled={busy || !choice} onClick={() => setConfirmOpen(true)}>Review settlement choice</button>}
            </>}>
            <div className="eh-dialog-content">
                {error && !confirmOpen && <div className="extra-hours-message extra-hours-error" role="alert">{error}</div>}
                {success && <div className="extra-hours-message extra-hours-success" role="status">{success}</div>}
                {detailLoading ? <p role="status">Loading request…</p> : request && <>
                    <div className="eh-request-summary"><div><h3>{request.academicTerm?.season} {request.academicTerm?.academicYear}</h3><p className="muted">Approved by {request.coordinatorDecision.decidedBy?.fullName || "Coordinator"}</p><RequestStatus status={request.status} /></div>
                        <div className="eh-price"><strong>{money(request.totalCost)}</strong><span>+{request.totalExtraHours} approved extra hours</span></div></div>
                    <ExtraHoursQuote quote={request} compact />
                    {request.coordinatorDecision.responseNote && <div className="eh-reason"><strong>Coordinator note</strong><p className="extra-hours-note">{request.coordinatorDecision.responseNote}</p></div>}
                    {request.canChooseSettlement ? <fieldset className="extra-hours-fieldset" disabled={busy}><legend>How would you like to settle?</legend>
                        <div className="eh-settlement-options">
                            <label className={`eh-settlement-option ${choice === "pay_now" ? "is-selected" : ""}`}><input type="radio" name="settlementChoice" value="pay_now" checked={choice === "pay_now"} onChange={() => setChoice("pay_now")} /><CreditCard size={21} aria-hidden="true" /><span><strong>Pay Now</strong><small>Continue to wallet or gateway payment. Your hours activate only after successful payment.</small></span></label>
                            <label className={`eh-settlement-option ${choice === "deferred_installment" ? "is-selected" : ""}`}><input type="radio" name="settlementChoice" value="deferred_installment" checked={choice === "deferred_installment"} onChange={() => setChoice("deferred_installment")} /><CalendarDays size={21} aria-hidden="true" /><span><strong>Next University Installment</strong><small>Continue to installment confirmation. A confirmed deferred charge activates the approved hours.</small></span></label>
                        </div><p className="muted">Confirming a choice here does not debit your wallet or add an installment charge. Your option cannot be switched after confirmation.</p>
                    </fieldset> : request.settlementOption && <div className="eh-reason"><strong>Selected: {optionLabel(request.settlementOption)}</strong><p>Confirmed {dateTime(request.settlementSelectedAt)}</p></div>}
                    {request.settlementNextStep && <div className="extra-hours-message" role="status"><strong>{request.settlementNextStep.kind === "payment" ? "Payment pending" : "Installment confirmation pending"}</strong><p>{request.settlementNextStep.message}</p></div>}
                </>}
            </div>
        </Dialog>
        <Dialog open={confirmOpen} title="Confirm settlement option?" description="Review your choice before confirming. It cannot be switched afterward." busy={busy} onClose={() => setConfirmOpen(false)}
            footer={<><button className="btn" data-autofocus disabled={busy} onClick={() => setConfirmOpen(false)}>Cancel</button><button className="btn btn-primary" disabled={busy || !request?.canChooseSettlement} onClick={confirmChoice}>{busy ? "Saving…" : choice === "pay_now" ? "Confirm Pay Now" : "Confirm Next Installment"}</button></>}>
            <div className="eh-dialog-content">{error && <div className="extra-hours-message extra-hours-error" role="alert">{error}</div>}<p><strong>{optionLabel(choice)}</strong> · {money(request?.totalCost || 0)}</p><p>No payment, installment charge or extra hours will be applied by this choice alone.</p></div>
        </Dialog>
        <Dialog open={Boolean(record)} title="Extra-hours financial record" onClose={() => setRecord(null)} footer={<button className="btn" onClick={() => setRecord(null)}>Close record</button>}>
            {record && <div className="eh-dialog-content"><div className="eh-request-summary"><RequestStatus status={record.status} /><strong>{money(record.amount)}</strong></div>
                <dl className="extra-hours-facts"><div><dt>Settlement option</dt><dd>{optionLabel(record.settlementOption)}</dd></div><div><dt>Method</dt><dd>{methodLabel(record.paymentMethod)}</dd></div>
                    <div><dt>Original confirmation</dt><dd>{dateTime(record.recordedAt)}</dd></div><div><dt>Paid date</dt><dd>{dateTime(record.paidAt)}</dd></div>
                    {record.transactionReference && <div><dt>Transaction reference</dt><dd className="mono eh-reference">{record.transactionReference}</dd></div>}
                    {record.deferredChargeReference && <div><dt>Deferred-charge reference</dt><dd className="mono eh-reference">{record.deferredChargeReference}</dd></div>}
                    {record.installment && <><div><dt>Related installment</dt><dd>{record.installment.reference}</dd></div><div><dt>Installment due</dt><dd>{dateTime(record.installment.dueDate)}</dd></div></>}
                </dl>{record.status === "deferred" && <p className="muted">This is an outstanding deferred charge, not a paid receipt.</p>}
                {record.reversal && <div className="eh-reason"><strong>{record.status === "refunded" ? "Wallet refund" : "Deferred charge cancelled"}</strong><p>{dateTime(record.reversal.at)}</p><p className="extra-hours-note">{record.reversal.reason}</p></div>}
                <Link onClick={() => setRecord(null)} to={`/student/extra-hours/${record.requestId}?tab=history`}>View related request →</Link>
            </div>}
        </Dialog>
        {guard.discardDialog}
    </section>;
}
