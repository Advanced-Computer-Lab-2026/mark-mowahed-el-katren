import { useEffect, useRef, useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, FormField } from "../../components/ui";
import { dateTime, money } from "./extraHoursShared.jsx";

export const reversalLabel = (record) => record.reversalAction === "refund" ? "Issue wallet refund" : "Cancel deferred charge";

/** Req 102, from the financial records list and from one record's page. */
export default function FinancialReversalDialog({ record, onClose, onReversed }) {
    const [reason, setReason] = useState(""), [error, setError] = useState(""), [fieldError, setFieldError] = useState("");
    const [busy, setBusy] = useState(false);
    const inFlight = useRef(false);
    useEffect(() => { setReason(""); setError(""); setFieldError(""); }, [record?.id]);
    const refund = record?.reversalAction === "refund";
    async function reverse(event) {
        event.preventDefault(); if (inFlight.current || busy) return;
        if (!reason.trim()) { setFieldError("Enter the cancellation reason."); document.getElementById("eh-reversal-reason")?.focus(); return; }
        inFlight.current = true;
        setBusy(true); setError("");
        try {
            const { data } = await axiosClient.post(`/extra-hours/financial-records/${record.id}/reverse`, { reason, version: record.version });
            onReversed(data.message + (data.notificationWarning ? " Some notifications could not be delivered." : ""));
        } catch (failure) { setError(failure.response?.data?.message || "We could not reverse this charge. Your reason has been kept."); }
        finally { inFlight.current = false; setBusy(false); }
    }
    return <Dialog open={Boolean(record)} title={refund ? "Authorize cancellation and wallet refund" : "Authorize deferred-charge cancellation"} busy={busy} onClose={onClose} footer={<><Button disabled={busy} onClick={onClose}>Cancel</Button><Button variant="danger" type="submit" form="eh-reversal-form" loading={busy}>{refund ? "Refund to wallet" : "Cancel charge"}</Button></>}>
        <form id="eh-reversal-form" noValidate onSubmit={reverse} className="eh-dialog-content"><strong>{record?.student?.fullName} · {money(record?.amount || 0)}</strong>
            <dl className="extra-hours-facts"><div><dt>Student ID</dt><dd>{record?.student?.studentId}</dd></div><div><dt>Academic term</dt><dd>{record?.academicTerm?.season} {record?.academicTerm?.academicYear}</dd></div><div><dt>Reference</dt><dd className="eh-reference">{record?.transactionReference || record?.deferredChargeReference}</dd></div><div><dt>Original confirmation</dt><dd>{dateTime(record?.recordedAt)}</dd></div></dl>
            <p>{refund ? "The full charge will be credited to the student's wallet once." : "The unpaid installment charge will be cancelled without wallet credit."} Related extra hours and owned draft additions will be revoked.</p>
            <Alert tone="warning">Only an advising draft can be reversed here. Processed schedules, missing installment links or ambiguous course ownership must be reconciled first.</Alert>
            <FormField label="Cancellation reason" required error={fieldError}><textarea id="eh-reversal-reason" rows={3} maxLength={500} value={reason} disabled={busy} onChange={(event) => { setReason(event.target.value); setFieldError(""); }} /></FormField>
            {error && <Alert tone="error">{error}</Alert>}
        </form>
    </Dialog>;
}
