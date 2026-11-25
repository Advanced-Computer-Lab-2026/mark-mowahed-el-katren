import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, ErrorState, LoadingState, PageHeader, Sheet, SheetSection } from "../../components/ui";
import FinancialReversalDialog, { reversalLabel } from "./FinancialReversalDialog.jsx";
import { METHOD_LABELS, OPTION_LABELS, RequestStatus, dateTime, money } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

/** Req 101: one extra-hours financial record, opened from the searched or filtered list. */
export default function ExtraHoursFinancialDetailPage() {
    const { recordId } = useParams();
    const { search } = useLocation();
    const [record, setRecord] = useState(null), [reversing, setReversing] = useState(false);
    const [error, setError] = useState(""), [canRetry, setCanRetry] = useState(true), [notice, setNotice] = useState(""), [reload, setReload] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        setError(""); setCanRetry(true);
        axiosClient.get(`/extra-hours/financial-records/${recordId}`, { signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) setRecord(data.record); })
            .catch((failure) => {
                if (controller.signal.aborted) return;
                setCanRetry(![400, 404].includes(failure.response?.status));
                setError(failure.response?.data?.message || "We could not load this record.");
            });
        return () => controller.abort();
    }, [recordId, reload]);
    const request = record?.request;
    return <section className="extra-hours-page">
        <PageHeader title={record ? `Financial record · ${record.student?.fullName ?? "Student"}` : "Financial record"} back={{ to: `/staff/extra-hours-financials${search}`, label: "Back to financial records" }}
            actions={record?.reversalAction && <Button className="btn-outline-danger" onClick={() => setReversing(true)}>{reversalLabel(record)}</Button>} />
        {notice && <Alert tone="success">{notice}</Alert>}
        {error && (record ? <Alert tone="error" action={<Button onClick={() => setReload((value) => value + 1)}>Try again</Button>}>{error} This record may be out of date.</Alert> : <ErrorState message={error} onRetry={canRetry ? () => setReload((value) => value + 1) : undefined} />)}
        {!record && !error && <LoadingState label="Loading this record..." />}
        {record && <Sheet>
            <SheetSection title={money(record.amount)}>
                <div className="eh-request-summary"><p className="muted">{record.student?.studentId} · {record.academicTerm?.season} {record.academicTerm?.academicYear}</p><RequestStatus status={record.status} /></div>
                <dl className="extra-hours-facts">
                    <div><dt>Settlement option</dt><dd>{OPTION_LABELS[record.settlementOption]}</dd></div>
                    <div><dt>Payment method</dt><dd>{METHOD_LABELS[record.paymentMethod]}</dd></div>
                    {record.transactionReference && <div><dt>Transaction reference</dt><dd className="eh-reference">{record.transactionReference}</dd></div>}
                    {record.deferredChargeReference && <div><dt>Deferred-charge reference</dt><dd className="eh-reference">{record.deferredChargeReference}</dd></div>}
                    <div><dt>Original confirmation</dt><dd>{dateTime(record.recordedAt)}</dd></div>
                    {record.paidAt && <div><dt>Paid</dt><dd>{dateTime(record.paidAt)}</dd></div>}
                    {record.installment && <><div><dt>Installment</dt><dd>{record.installment.reference}</dd></div><div><dt>Installment due date</dt><dd>{dateTime(record.installment.dueDate)}</dd></div></>}
                    <div><dt>Student</dt><dd><Link to={`/staff/students/${record.student?.id}`}>{record.student?.fullName}</Link></dd></div>
                </dl>
            </SheetSection>
            {record.reversal && <SheetSection title={record.status === "refunded" ? "Refund" : "Cancellation"}><dl className="extra-hours-facts">
                <div><dt>{record.status === "refunded" ? "Refunded to the wallet" : "Cancelled"}</dt><dd>{dateTime(record.reversal.at)}</dd></div><div><dt>By</dt><dd>{record.reversal.by ?? "Not recorded"}</dd></div><div><dt>Reason</dt><dd className="extra-hours-note">{record.reversal.reason}</dd></div>
            </dl></SheetSection>}
            {request && <SheetSection title={`Request ${request.reference}`}>
                <div className="eh-request-summary"><p className="muted">Advisor: {request.advisor ?? "Not recorded"} · Submitted {dateTime(request.submittedAt)}</p><Link to={`/staff/students/${record.student?.id}/extra-hours/${request.id}`}>Open request</Link></div>
                <div className="extra-hours-table-wrap"><table className="table"><thead><tr><th scope="col">Course</th><th scope="col">Extra hours</th><th scope="col">Rate</th><th scope="col">Subtotal</th></tr></thead>
                    <tbody>{request.requestedCourses.map((course) => <tr key={course.offering}><td><strong>{course.canonicalCode}</strong><br />{course.title}<span className="eh-cell-meta">{course.isRepeated ? "Repeated course" : "New course"}</span></td><td>{course.requestedExtraHours}</td><td>{money(course.ratePerHour)} / hour</td><td>{money(course.costSubtotal)}</td></tr>)}</tbody></table></div>
                <p className="extra-hours-total"><strong>{request.totalExtraHours} extra hours · {money(request.totalCost)}</strong></p>
                <Alert tone="info"><strong>Coordinator response</strong><p className="extra-hours-note">{request.decision.responseNote}</p><span>{request.decision.decidedBy} · {dateTime(request.decision.decidedAt)}</span></Alert>
            </SheetSection>}
        </Sheet>}
        <FinancialReversalDialog record={reversing ? record : null} onClose={() => setReversing(false)} onReversed={(message) => { setNotice(message); setReversing(false); setReload((value) => value + 1); }} />
    </section>;
}
