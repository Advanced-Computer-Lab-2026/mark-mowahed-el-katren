import { useRef, useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, EmptyState, ErrorState, FormField, LoadingState, PageHeader } from "../../components/ui";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import useListQuery from "../../hooks/useListQuery.js";
import { ExtraHoursPagination } from "./extraHoursListShared.jsx";
import { EXTRA_HOURS_LABELS, dateTime, money, RequestStatus } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

export default function ExtraHoursFinancialsPage() {
    const [selected, setSelected] = useState(null), [reason, setReason] = useState(""), [error, setError] = useState(""), [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false), [fieldError, setFieldError] = useState("");
    const inFlight = useRef(false);
    const query = useListQuery({ filterKeys: ["startDate", "endDate", "settlementOption", "status", "page", "studentId"], pageKey: "page", load: async ({ q, ...params }, signal) => (await axiosClient.get("/extra-hours/financial-records", { params: { ...params, ...(q && { studentId: q }) }, signal })).data });
    const list = query.rows;
    async function reverse(event) {
        event.preventDefault(); if (inFlight.current || busy) return;
        if (!reason.trim()) { setFieldError("Enter the cancellation reason."); document.getElementById("eh-reversal-reason")?.focus(); return; }
        inFlight.current = true;
        setBusy(true); setError(""); setNotice("");
        try {
            const { data } = await axiosClient.post(`/extra-hours/financial-records/${selected.id}/reverse`, { reason, version: selected.version });
            setNotice(data.message + (data.notificationWarning ? " Some notifications could not be delivered." : "")); setSelected(null); setReason(""); query.retry();
        } catch (failure) { setError(failure.response?.data?.message || "We could not reverse this charge. Your reason has been kept."); }
        finally { inFlight.current = false; setBusy(false); }
    }
    return <section className="extra-hours-page"><PageHeader title="Extra-hours financial records" description="Date filters include whole days in Africa/Cairo." />
        {notice && <Alert tone="success">{notice}</Alert>}
        <ListToolbar query={query} searchLabel="Search by student ID" resultLabel={query.refreshing ? "Updating..." : `${list?.pagination.total || 0} records`}>
            <FormField label="Start date"><input type="date" value={query.filters.startDate} onChange={(event) => query.setFilter("startDate", event.target.value)} /></FormField>
            <FormField label="End date"><input type="date" value={query.filters.endDate} onChange={(event) => query.setFilter("endDate", event.target.value)} /></FormField>
            <FilterSelect label="Settlement option" value={query.filters.settlementOption} onChange={(value) => query.setFilter("settlementOption", value)}><option value="">All options</option><option value="pay_now">Pay Now</option><option value="deferred_installment">Next Installment</option></FilterSelect>
            <FilterSelect label="Status" value={query.filters.status} onChange={(value) => query.setFilter("status", value)}><option value="">All statuses</option>{["paid", "deferred", "cancelled", "refunded"].map((status) => <option key={status} value={status}>{EXTRA_HOURS_LABELS[status]}</option>)}</FilterSelect>
        </ListToolbar>
        {query.error && (list ? <Alert tone="error" action={<Button onClick={query.retry}>Try again</Button>}>{query.error} Results may be out of date.</Alert> : <ErrorState message={query.error} onRetry={query.retry} />)}
        {query.initialLoading ? <LoadingState label="Loading financial records..." /> : list && <section className="card">{list.records.length ? <div className="extra-hours-table-wrap"><table className="table eh-request-table"><thead><tr><th>Student</th><th>Term</th><th>Amount / option</th><th>Reference</th><th>Original confirmation</th><th>Status</th><th>Action</th></tr></thead><tbody>{list.records.map((record) => <tr key={record.id}>
            <td>{record.student?.fullName}<span className="eh-cell-meta">{record.student?.studentId}</span></td><td>{record.academicTerm?.season} {record.academicTerm?.academicYear}</td><td>{money(record.amount)}<span className="eh-cell-meta">{record.settlementOption === "pay_now" ? "Pay Now" : "Next Installment"}</span></td><td className="eh-reference">{record.transactionReference || record.deferredChargeReference}</td><td>{dateTime(record.recordedAt)}</td><td><RequestStatus status={record.status} /></td><td>{record.reversalAction ? <Button onClick={() => { setSelected(record); setReason(""); setError(""); setFieldError(""); }}>{record.reversalAction === "refund" ? "Issue wallet refund" : "Cancel deferred charge"}</Button> : <span className="muted">Already reversed</span>}</td>
        </tr>)}</tbody></table></div> : <EmptyState title={query.activeCount ? "No records match these filters" : "No financial records yet"} description="Successful payments and confirmed installment charges appear here." />}<ExtraHoursPagination pagination={list.pagination} query={query} /></section>}
        <Dialog open={Boolean(selected)} title={selected?.reversalAction === "refund" ? "Authorize cancellation and wallet refund" : "Authorize deferred-charge cancellation"} busy={busy} onClose={() => setSelected(null)} footer={<><Button disabled={busy} onClick={() => setSelected(null)}>Cancel</Button><Button variant="danger" type="submit" form="eh-reversal-form" loading={busy}>{selected?.reversalAction === "refund" ? "Refund to wallet" : "Cancel charge"}</Button></>}>
            <form id="eh-reversal-form" noValidate onSubmit={reverse} className="eh-dialog-content"><strong>{selected?.student?.fullName} · {money(selected?.amount || 0)}</strong>
                <dl className="extra-hours-facts"><div><dt>Student ID</dt><dd>{selected?.student?.studentId}</dd></div><div><dt>Academic term</dt><dd>{selected?.academicTerm?.season} {selected?.academicTerm?.academicYear}</dd></div><div><dt>Reference</dt><dd className="eh-reference">{selected?.transactionReference || selected?.deferredChargeReference}</dd></div><div><dt>Original confirmation</dt><dd>{dateTime(selected?.recordedAt)}</dd></div></dl>
                <p>{selected?.reversalAction === "refund" ? "The full charge will be credited to the student's wallet once." : "The unpaid installment charge will be cancelled without wallet credit."} Related extra hours and owned draft additions will be revoked.</p>
                <Alert tone="warning">Only an advising draft can be reversed here. Processed schedules, missing installment links or ambiguous course ownership must be reconciled first.</Alert>
                <FormField label="Cancellation reason" required error={fieldError}><textarea id="eh-reversal-reason" rows={3} maxLength={500} value={reason} disabled={busy} onChange={(event) => { setReason(event.target.value); setFieldError(""); }} /></FormField>
                {error && <Alert tone="error">{error}</Alert>}
            </form>
        </Dialog>
    </section>;
}
