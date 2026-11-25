import { useEffect, useState } from "react";
import { ArrowLeftRight, Clock, CheckCircle2, XCircle, MinusCircle } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useConfirm } from "../components/ui/ConfirmProvider.jsx";
import "./MySlotChangesPage.css";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const STATUS_CONFIG = {
    pending:   { label: "Pending",   badgeClass: "badge badge-warning",  Icon: Clock },
    approved:  { label: "Approved",  badgeClass: "badge badge-success",  Icon: CheckCircle2 },
    rejected:  { label: "Rejected",  badgeClass: "badge badge-danger",   Icon: XCircle },
    withdrawn: { label: "Withdrawn", badgeClass: "badge",                Icon: MinusCircle },
};

const SLOT_TYPE_LABELS = {
    lecture: "Lecture",
    tutorial: "Tutorial",
    lab: "Lab",
};

function slotLabel(slot) {
    if (!slot) return "—";
    return `${slot.day} ${slot.startTime}–${slot.endTime} · ${slot.room} (Group ${slot.groupNumber})`;
}

export default function MySlotChangesPage() {
    const confirm = useConfirm();
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [withdrawingId, setWithdrawingId] = useState(null);
    const [actionError, setActionError] = useState("");
    const [actionSuccess, setActionSuccess] = useState("");

    async function load() {
        setLoading(true);
        setError("");
        try {
            const { data } = await axiosClient.get("/overrides/slot-changes/me");
            setRequests(data.overrides || []);
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not load your slot-change requests.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => { load(); }, []);

    async function handleWithdraw(id) {
        if (withdrawingId) return;
        const confirmed = await confirm({
            title: "Withdraw request",
            message: "Are you sure you want to withdraw this slot-change request?",
            confirmLabel: "Withdraw",
            danger: true,
        });
        if (!confirmed) return;
        setWithdrawingId(id);
        setActionError("");
        setActionSuccess("");
        try {
            const { data } = await axiosClient.patch(`/overrides/slot-changes/${id}/withdraw`);
            setRequests((prev) => prev.map((r) => r._id === id ? { ...r, status: "withdrawn" } : r));
            setActionSuccess(`Request withdrawn.${data.notificationWarning ? ` ${data.notificationWarning}` : ""}`);
        } catch (requestError) {
            setActionError(requestError.response?.data?.message || "Could not withdraw the request.");
        } finally {
            setWithdrawingId(null);
        }
    }

    return (
        <section className="slot-changes-page">
            <header className="slot-changes-heading">
                <div>
                    <span className="slot-changes-eyebrow">Advising</span>
                    <h1>My slot-change requests</h1>
                    <p>View your slot-change requests, their statuses and advisor responses.</p>
                </div>
            </header>

            {actionSuccess && (
                <div className="slot-changes-message slot-changes-success" role="status">
                    <CheckCircle2 size={16} /> {actionSuccess}
                </div>
            )}
            {actionError && (
                <div className="slot-changes-message slot-changes-error" role="alert">
                    <span>{actionError}</span>
                </div>
            )}
            {error && (
                <div className="slot-changes-message slot-changes-error" role="alert">
                    <span>{error}</span>
                    <button className="btn" type="button" onClick={load}>Try again</button>
                </div>
            )}

            {loading && requests.length === 0 && !error ? (
                <div className="state" role="status">Loading your requests…</div>
            ) : !error && requests.length === 0 ? (
                <div className="card slot-changes-empty">
                    <ArrowLeftRight size={28} aria-hidden="true" />
                    <p>You have no slot-change requests.</p>
                </div>
            ) : requests.length > 0 && (
                <div className="slot-changes-list">
                    {requests.map((request) => {
                        const config = STATUS_CONFIG[request.status] || STATUS_CONFIG.pending;
                        const StatusIcon = config.Icon;
                        return (
                            <article className="card slot-changes-card" key={request._id}>
                                <div className="slot-changes-card-header">
                                    <div className="slot-changes-card-title">
                                        <strong>{request.course ? `${request.course.canonicalCode} · ${request.course.title}` : "Course unavailable"}</strong>
                                        <div className="slot-changes-card-badges">
                                            <span className={config.badgeClass}><StatusIcon size={14} /> {config.label}</span>
                                            <span className="badge badge-accent">{SLOT_TYPE_LABELS[request.slotType] ?? request.slotType}</span>
                                        </div>
                                    </div>
                                    {request.academicTerm && (
                                        <span className="slot-changes-term">{request.academicTerm.academicYear} {request.academicTerm.season}</span>
                                    )}
                                </div>

                                <div className="slot-changes-card-body">
                                    <dl className="slot-changes-facts">
                                        <div>
                                                {request.preferenceNote && <>
                                                    <dt>Your preference</dt>
                                                    <dd>{request.preferenceNote}</dd>
                                                </>}
                                        </div>
                                        {request.currentSlot && (
                                            <div>
                                                <dt>Current slot</dt>
                                                <dd className="mono">{slotLabel(request.currentSlot)}</dd>
                                            </div>
                                        )}
                                        {request.status === "approved" && request.replacementSlot && (
                                            <div>
                                                <dt>Approved replacement</dt>
                                                <dd className="mono slot-changes-approved">{slotLabel(request.replacementSlot)}</dd>
                                            </div>
                                        )}
                                        {request.advisor && (
                                            <div>
                                                <dt>Advisor</dt>
                                                <dd>{request.advisor.fullName} ({request.advisor.email})</dd>
                                            </div>
                                        )}
                                        {!request.advisor && request.status === "pending" && (
                                            <div>
                                                <dt>Next step</dt>
                                                <dd>A coordinator can review this request.</dd>
                                            </div>
                                        )}
                                        {request.responseNote && (
                                            <div>
                                                <dt>Response note</dt>
                                                <dd>{request.responseNote}</dd>
                                            </div>
                                        )}
                                        {request.resolvedBy && (
                                            <div>
                                                <dt>Resolved by</dt>
                                                <dd>{request.resolvedBy.fullName} on {dateTime.format(new Date(request.resolvedAt))}</dd>
                                            </div>
                                        )}
                                    </dl>
                                </div>

                                <div className="slot-changes-card-footer">
                                    <span className="muted">Submitted {dateTime.format(new Date(request.createdAt))}</span>
                                    {request.status === "pending" && (
                                        <button
                                            className="btn btn-outline-danger"
                                            type="button"
                                            disabled={withdrawingId === request._id}
                                            onClick={() => handleWithdraw(request._id)}
                                        >
                                            <MinusCircle size={14} />
                                            {withdrawingId === request._id ? "Withdrawing…" : "Withdraw"}
                                        </button>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
