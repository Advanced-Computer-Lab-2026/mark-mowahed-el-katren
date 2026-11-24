import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Download } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, ErrorState, LoadingState, PageHeader, Sheet, SheetSection } from "../../components/ui";
import { RequestStatus, dateTime, downloadFile, money } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

/** Req 94: a payment receipt, or the confirmation of a deferred charge that has not been paid. */
export default function StudentFinancialDocumentPage() {
    const { recordId } = useParams();
    const { search } = useLocation();
    const [record, setRecord] = useState(null);
    const [error, setError] = useState(""), [canRetry, setCanRetry] = useState(true), [reload, setReload] = useState(0);
    const [downloading, setDownloading] = useState(false), [downloadError, setDownloadError] = useState("");
    useEffect(() => {
        const controller = new AbortController();
        setRecord(null); setError(""); setCanRetry(true);
        axiosClient.get(`/extra-hours/financial-records/me/${recordId}`, { signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) setRecord(data.document); })
            .catch((failure) => {
                if (controller.signal.aborted) return;
                setCanRetry(![400, 404].includes(failure.response?.status));
                setError(failure.response?.data?.message || "We could not load this document.");
            });
        return () => controller.abort();
    }, [recordId, reload]);
    async function download() {
        setDownloading(true); setDownloadError("");
        try { await downloadFile(`/extra-hours/financial-records/me/${recordId}/pdf`, `${paid ? "payment-receipt" : "deferred-payment-confirmation"}-${record.number}.pdf`); }
        catch (failure) { setDownloadError(failure.message); }
        finally { setDownloading(false); }
    }
    const paid = record?.kind === "paid_receipt";
    return <section className="extra-hours-page">
        <PageHeader title={record?.title ?? "Payment document"} back={{ to: `/student/extra-hours/history${search}`, label: "Back to financial history" }}
            actions={record && <Button variant="primary" icon={Download} loading={downloading} onClick={download}>Download PDF</Button>} />
        {downloadError && <Alert tone="error">{downloadError}</Alert>}
        {error ? <ErrorState message={error} onRetry={canRetry ? () => setReload((value) => value + 1) : undefined} /> : !record ? <LoadingState label="Loading this document..." /> : <Sheet>
            <SheetSection title={record.number}>
                <div className="eh-request-summary"><p className="muted">{record.student.fullName} · {record.student.studentId} · {record.academicTerm?.season} {record.academicTerm?.academicYear}</p><RequestStatus status={record.status} /></div>
                {!paid && <Alert tone="info">{record.status === "cancelled" ? "This deferred charge was cancelled, so nothing is due. It is not a paid receipt." : "This amount was added to your university installment. It has not been paid, so this is not a paid receipt."}</Alert>}
                {record.reversal && <Alert tone="warning">{record.status === "refunded" ? "Refunded to your wallet" : "Cancelled"} on {dateTime(record.reversal.at)}: {record.reversal.reason}</Alert>}
                <dl className="extra-hours-facts">{paid ? <>
                    <div><dt>Amount paid</dt><dd>{money(record.amount)}</dd></div>
                    <div><dt>Payment method</dt><dd>{record.paymentMethod}</dd></div>
                    <div><dt>Transaction reference</dt><dd className="eh-reference">{record.transactionReference}</dd></div>
                    <div><dt>Payment date</dt><dd>{dateTime(record.paidAt)}</dd></div>
                </> : <>
                    <div><dt>Amount due</dt><dd>{money(record.amountDue)}</dd></div>
                    <div><dt>Related installment</dt><dd>{record.installment.reference}</dd></div>
                    <div><dt>Installment due date</dt><dd>{dateTime(record.installment.dueDate)}</dd></div>
                    <div><dt>Confirmation date</dt><dd>{dateTime(record.confirmedAt)}</dd></div>
                    <div><dt>Deferred-charge reference</dt><dd className="eh-reference">{record.deferredChargeReference}</dd></div>
                </>}
                    <div><dt>Request ID</dt><dd><Link to={`/student/extra-hours/${record.requestId}`}>{record.requestReference}</Link></dd></div>
                </dl>
            </SheetSection>
            <SheetSection title="Courses"><div className="extra-hours-table-wrap"><table className="table">
                <thead><tr><th scope="col">Course</th><th scope="col">Extra hours</th><th scope="col">Rate</th><th scope="col">Subtotal</th></tr></thead>
                <tbody>{record.courses.map((course) => <tr key={course.canonicalCode}><td><strong>{course.canonicalCode}</strong><br />{course.title}<span className="eh-cell-meta">{course.isRepeated ? "Repeated course" : "New course"}</span></td><td>{course.requestedExtraHours}</td><td>{money(course.ratePerHour)} / hour</td><td>{money(course.costSubtotal)}</td></tr>)}</tbody>
            </table></div><p className="extra-hours-total"><strong>{record.totalExtraHours} extra hours · {money(record.amount)}</strong></p></SheetSection>
        </Sheet>}
    </section>;
}
