import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCheck, ClipboardCheck, Flag } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, EmptyState, ErrorState, FormField, LoadingState } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import MailToolbar from "./MailToolbar.jsx";
import { REVIEW_NOTE_MAX, announceReportsChange, formatDateTime, requestError, roleText } from "./messagesShared.js";

const LIST_LIMIT = 100;
const STATUSES = [
    ["pending", "Waiting"],
    ["reviewed", "Reviewed"],
    ["dismissed", "Dismissed"],
    ["all", "All"],
];
const STATUS_TEXT = { pending: "Waiting", reviewed: "Reviewed", dismissed: "Dismissed" };
const STATUS_BADGE = { pending: "badge-warning", reviewed: "badge-success", dismissed: "" };

function personLine(person) {
    if (!person) return "Unknown person";
    return [person.fullName, roleText(person), person.email].filter(Boolean).join(" · ");
}

/** Decide one waiting report: reviewed when staff dealt with it, dismissed when nothing was needed. */
function ReviewReportDialog({ report, onClose, onDone }) {
    const [note, setNote] = useState("");
    const [saving, setSaving] = useState("");
    const [error, setError] = useState("");

    async function decide(status) {
        setSaving(status);
        setError("");
        try {
            await axiosClient.patch(`/messages/reports/${report._id}`, { status, reviewNote: note.trim() });
            onDone();
        } catch (requestFailure) {
            // Another reviewer decided first: the list will show their decision.
            if (requestFailure.response?.status === 409) {
                onDone();
                return;
            }
            setError(requestError(requestFailure, "We could not save the review."));
            setSaving("");
        }
    }

    return (
        <Dialog open onClose={onClose} title="Review this report" busy={Boolean(saving)}
            footer={<>
                <Button onClick={onClose} disabled={Boolean(saving)}>Cancel</Button>
                <Button loading={saving === "dismissed"} disabled={Boolean(saving)} onClick={() => decide("dismissed")}>Dismiss</Button>
                <Button variant="primary" icon={ClipboardCheck} loading={saving === "reviewed"} disabled={Boolean(saving)} onClick={() => decide("reviewed")}>Mark reviewed</Button>
            </>}>
            <div className="report-form">
                <blockquote className="report-quote">
                    <strong>{report.reportedUser?.fullName ?? report.message?.senderName}</strong>
                    <span>{report.message?.body}</span>
                </blockquote>
                <p className="muted">Mark it reviewed once you have dealt with it, or dismiss it when no action is needed. Either decision is final.</p>
                <FormField label="Note" description={`Optional, for other staff. ${note.length} of ${REVIEW_NOTE_MAX} characters.`} error={error}>
                    <textarea data-autofocus rows={3} value={note} maxLength={REVIEW_NOTE_MAX} onChange={(event) => { setNote(event.target.value); setError(""); }} />
                </FormField>
            </div>
        </Dialog>
    );
}

/**
 * Reported direct messages for coordinators and administrators, oldest waiting first. Each shows
 * only the reported message, its sender, the reporter and their reason, never the whole conversation.
 */
export default function ReportsPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const requested = searchParams.get("status");
    const status = STATUSES.some(([value]) => value === requested) ? requested : "pending";
    const [reviewing, setReviewing] = useState(null);

    const reports = useLoad(
        async (signal) => (await axiosClient.get("/messages/reports", { params: { status }, signal })).data.reports,
        { key: status, fallback: "We could not load the reports." },
    );
    const rows = reports.data;

    function setStatus(next) {
        const params = new URLSearchParams(searchParams);
        if (next === "pending") params.delete("status");
        else params.set("status", next);
        setSearchParams(params, { replace: true });
    }

    function reviewed() {
        setReviewing(null);
        reports.reload();
        announceReportsChange();
    }

    let list;
    if (!rows) {
        list = reports.error ? <ErrorState message={reports.error} onRetry={reports.reload} /> : <LoadingState label="Loading reports..." />;
    } else if (rows.length === 0) {
        list = status === "pending"
            ? <EmptyState icon={CheckCheck} title="No reports waiting" description="Messages people report appear here for review." />
            : <EmptyState icon={Flag} title="No reports here" description="Choose another status to see other reports." />;
    } else {
        list = (
            <ul className="report-list">
                {rows.map((report) => (
                    <li key={report._id} className="report-item">
                        <div className="report-item-head">
                            <span>
                                <strong>{report.reportedUser?.fullName ?? "Unknown person"}</strong>
                                <small>{[report.reportedUser && roleText(report.reportedUser), report.reportedUser?.email].filter(Boolean).join(" · ")}</small>
                            </span>
                            <span className={`badge ${STATUS_BADGE[report.status]}`}>{STATUS_TEXT[report.status]}</span>
                        </div>
                        <blockquote className="report-quote">
                            <span>{report.message?.body ?? "This message is no longer available."}</span>
                            {report.message && <small>Sent {formatDateTime(report.message.createdAt)}</small>}
                        </blockquote>
                        <dl className="report-facts">
                            <div><dt>Reported by</dt><dd>{personLine(report.reporter)}, {formatDateTime(report.createdAt)}</dd></div>
                            <div><dt>Reason</dt><dd className="report-text">{report.reason}</dd></div>
                            {report.status !== "pending" && (
                                <div>
                                    <dt>Decision</dt>
                                    <dd>
                                        {STATUS_TEXT[report.status]} by {report.reviewedBy?.fullName ?? "staff"}, {formatDateTime(report.reviewedAt)}
                                        {report.reviewNote && <span className="report-text">{report.reviewNote}</span>}
                                    </dd>
                                </div>
                            )}
                        </dl>
                        {report.status === "pending" && (
                            <div className="report-actions">
                                <Button variant="primary" className="btn-sm" icon={ClipboardCheck} onClick={() => setReviewing(report)}>Review</Button>
                            </div>
                        )}
                    </li>
                ))}
            </ul>
        );
    }

    return (
        <>
            {reports.error && rows && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={reports.reload}>Try again</Button>}>
                    {reports.error} This list may be out of date.
                </Alert>
            )}
            <MailToolbar>
                <div className="mail-filter" role="group" aria-label="Show">
                    {STATUSES.map(([value, label]) => (
                        <Button key={value} className="btn-sm" aria-pressed={status === value} onClick={() => setStatus(value)}>{label}</Button>
                    ))}
                </div>
            </MailToolbar>
            <section className="card mail-list-card" aria-label="Reported messages">
                {list}
                {rows?.length === LIST_LIMIT && <p className="muted mail-limit">Showing the {LIST_LIMIT} oldest{status === "pending" ? " waiting" : ""}.</p>}
            </section>
            {reviewing && <ReviewReportDialog report={reviewing} onClose={() => setReviewing(null)} onDone={reviewed} />}
        </>
    );
}
