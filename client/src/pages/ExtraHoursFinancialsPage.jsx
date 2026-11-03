import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axiosClient from "../api/axiosClient.js";
import Dialog from "../components/Dialog.jsx";
import { dateTime, money, RequestStatus } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

const emptyFilters = { studentId: "", startDate: "", endDate: "", settlementOption: "", status: "" };
export default function ExtraHoursFinancialsPage() {
    const [params, setParams] = useSearchParams();
    const [filters, setFilters] = useState(() => Object.fromEntries(Object.keys(emptyFilters).map((key) => [key, params.get(key) || ""])));
    const [data, setData] = useState(null), [error, setError] = useState(""), [notice, setNotice] = useState("");
    const [loading, setLoading] = useState(true), [reload, setReload] = useState(0);
    const [selected, setSelected] = useState(null), [reason, setReason] = useState(""), [actionError, setActionError] = useState("");
    const [busy, setBusy] = useState(false);
    const query = params.toString();
    useEffect(() => {
        setFilters(Object.fromEntries(Object.keys(emptyFilters).map((key) => [key, params.get(key) || ""])));
    }, [query]);
    useEffect(() => {
        let cancelled = false;
        setLoading(true); setError("");
        axiosClient.get(`/extra-hours/financial-records?${query}`)
            .then(({ data: result }) => { if (!cancelled) setData(result); })
            .catch((failure) => { if (!cancelled) setError(failure.response?.data?.message || "Could not load financial records."); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [query, reload]);
    function update(event) { setFilters({ ...filters, [event.target.name]: event.target.value }); }
    async function reverse() {
        if (busy || !reason.trim()) return;
        setBusy(true); setActionError("");
        try {
            const { data: result } = await axiosClient.post(`/extra-hours/financial-records/${selected.id}/reverse`, { reason, version: selected.version });
            setNotice(result.message + (result.notificationWarning ? " Some notifications could not be delivered." : ""));
            setSelected(null); setReason(""); setReload((value) => value + 1);
        } catch (failure) {
            setActionError(failure.response?.data?.message || "Reversal could not be completed. Your reason has been kept for retry.");
        } finally { setBusy(false); }
    }
    return <section className="extra-hours-page">
        <Link className="eh-back" to="/staff/students">Back to student directory</Link>
        <header className="extra-hours-heading"><div><h1>Extra-hours financial records</h1><p className="muted">Filter settled charges and authorize eligible cancellations. Date filters include whole days in Africa/Cairo.</p></div></header>
        {notice && <div className="extra-hours-message extra-hours-success" role="status">{notice}</div>}
        <form className="card eh-financial-filters" onSubmit={(event) => { event.preventDefault(); setParams(Object.fromEntries(Object.entries(filters).filter(([, value]) => value))); }}>
            <label>Student ID<input name="studentId" value={filters.studentId} onChange={update} maxLength={100} /></label>
            <label>Start date<input name="startDate" type="date" value={filters.startDate} onChange={update} /></label>
            <label>End date<input name="endDate" type="date" value={filters.endDate} onChange={update} /></label>
            <label>Settlement option<select name="settlementOption" value={filters.settlementOption} onChange={update}><option value="">All options</option><option value="pay_now">Pay Now</option><option value="deferred_installment">Next Installment</option></select></label>
            <label>Status<select name="status" value={filters.status} onChange={update}><option value="">All statuses</option>{["paid", "deferred", "cancelled", "refunded"].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
            <div className="extra-hours-actions"><button className="btn btn-primary" type="submit">Apply filters</button><button type="button" className="btn" onClick={() => { setFilters(emptyFilters); setParams({}); }}>Clear</button></div>
        </form>
        {error ? <div className="extra-hours-message extra-hours-error" role="alert">{error} <button className="btn" onClick={() => setReload((value) => value + 1)}>Retry</button></div>
            : loading ? <p role="status">Loading financial records…</p>
            : <div className="card eh-queue"><div className="extra-hours-table-wrap"><table className="table eh-request-table"><thead><tr><th>Student</th><th>Term</th><th>Amount / option</th><th>Reference</th><th>Original confirmation</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>{data?.records.map((record) => <tr key={record.id}>
                    <td>{record.student?.fullName || "Unavailable student"}<span className="eh-cell-meta">{record.student?.studentId}</span></td>
                    <td>{record.academicTerm?.season}<span className="eh-cell-meta">{record.academicTerm?.academicYear}</span></td>
                    <td>{money(record.amount)}<span className="eh-cell-meta">{record.settlementOption === "pay_now" ? "Pay Now" : "Next Installment"}</span></td>
                    <td className="eh-reference mono">{record.transactionReference || record.deferredChargeReference}</td><td>{dateTime(record.recordedAt)}</td><td><RequestStatus status={record.status} /></td>
                    <td><button className="btn" disabled={!record.reversalAction} onClick={() => { setSelected(record); setReason(""); setActionError(""); }}>{record.reversalAction === "refund" ? "Issue wallet refund" : record.reversalAction === "cancel_deferred" ? "Cancel deferred charge" : "Already reversed"}</button></td>
                </tr>)}</tbody></table></div>
                {!data?.records.length && <div className="eh-empty">No financial records match these filters.</div>}
                {data?.pagination.total > 0 && <footer className="eh-pagination"><span>Page {data.pagination.page} of {data.pagination.totalPages} · {data.pagination.total} records</span><div className="extra-hours-actions">
                    <button className="btn" disabled={data.pagination.page <= 1} onClick={() => { const next = new URLSearchParams(params); next.set("page", String(data.pagination.page - 1)); setParams(next); }}>Previous</button>
                    <button className="btn" disabled={data.pagination.page >= data.pagination.totalPages} onClick={() => { const next = new URLSearchParams(params); next.set("page", String(data.pagination.page + 1)); setParams(next); }}>Next</button>
                </div></footer>}
            </div>}
        <Dialog open={Boolean(selected)} title={selected?.reversalAction === "refund" ? "Authorize cancellation and wallet refund" : "Authorize deferred-charge cancellation"} busy={busy} onClose={() => setSelected(null)}
            footer={<><button className="btn" disabled={busy} onClick={() => setSelected(null)}>Cancel</button><button className="btn btn-primary" disabled={busy || !reason.trim()} onClick={reverse}>{busy ? "Saving…" : "Confirm reversal"}</button></>}>
            {selected && <div className="eh-dialog-content">
                <p><strong>{selected.student?.fullName} · {money(selected.amount)}</strong></p>
                <p>{selected.reversalAction === "refund" ? "The full charge will be credited to the student's wallet once." : "The unpaid charge will be cancelled in its linked installment. No wallet credit will be issued."} Related extra-hour allowance and owned draft additions will be revoked.</p>
                <p className="muted">Only an advising draft can be reversed here. Processed schedules, missing installment links or ambiguous course ownership must be reconciled first.</p>
                <label>Cancellation reason<textarea required maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} /></label>
                {actionError && <div className="extra-hours-message extra-hours-error" role="alert">{actionError}</div>}
            </div>}
        </Dialog>
    </section>;
}
