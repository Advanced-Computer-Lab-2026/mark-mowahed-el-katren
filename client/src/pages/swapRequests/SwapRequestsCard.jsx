import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import GucCalendar from "../../components/GucCalendar.jsx";
import { Alert, Button, Dialog, EmptyState, ErrorState, LoadingState, useConfirm } from "../../components/ui";
import { formatDateTime, formatTerm } from "../students/studentsShared.js";
import "./SwapRequests.css";

// The four statuses Req 38 names. `status` from the API is already the effective one, so an
// open request past the swap deadline arrives as "expired".
const STATUS = {
    open: { label: "Open", badge: "badge-warning" },
    completed: { label: "Completed", badge: "badge-success" },
    withdrawn: { label: "Withdrawn", badge: "" },
    expired: { label: "Expired", badge: "" },
};

function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

function groupList(groups) {
    return groups.map((group) => group.groupNumber).join(", ");
}

function toCalendarSession(session) {
    return { ...session, course: session.courseCode, type: session.type.charAt(0).toUpperCase() + session.type.slice(1) };
}

/** What happened to a request the student submitted, in one sentence. */
function outcome(request) {
    switch (request.status) {
        case "open":
            return `Open until ${formatDateTime(request.swapDeadline)}. A student in one of these groups can complete it.`;
        case "completed":
            return `You moved into group ${request.completedIntoGroup?.groupNumber ?? "unknown"} on ${formatDateTime(request.completedAt)}.`;
        case "withdrawn":
            return request.withdrawnReason === "completed_other_swap"
                ? "Closed automatically when you completed another student's swap."
                : `You withdrew it on ${formatDateTime(request.withdrawnAt)}.`;
        case "expired":
            return `Expired when the swap deadline passed on ${formatDateTime(request.swapDeadline)}.`;
        default:
            return "";
    }
}

/**
 * The signed-in normal student's whole-schedule swap requests (Req 38), with Withdraw for an
 * open one (Req 39), and the swaps they completed for other students. `reloadKey` changes
 * when the page submits a new request, so the list never lags behind it.
 */
export default function SwapRequestsCard({ hasSchedule, reloadKey, onNotice }) {
    const confirm = useConfirm();
    const [state, setState] = useState({ status: "loading" });
    const [withdrawingId, setWithdrawingId] = useState("");
    const [actionError, setActionError] = useState("");
    const [details, setDetails] = useState(null);
    const headingRef = useRef(null);

    const load = useCallback(async ({ loading = true } = {}) => {
        if (loading) setState({ status: "loading" });
        try {
            const { data } = await axiosClient.get("/swap-requests/mine");
            setState({ status: "ready", requests: data.requests, completedByMe: data.completedByMe });
        } catch (error) {
            setState({ status: "error", message: requestError(error, "We could not load your swap requests.") });
        }
    }, []);

    useEffect(() => {
        load();
    }, [load, reloadKey]);

    async function withdraw(request) {
        const confirmed = await confirm({
            title: "Withdraw this swap request?",
            message: `No one will be able to complete your request to move from group ${request.currentGroup.groupNumber} into ${request.desiredGroups.length === 1 ? "group" : "groups"} ${groupList(request.desiredGroups)}. You can submit a new request before the swap deadline.`,
            confirmLabel: "Withdraw request",
            danger: true,
        });
        if (!confirmed) return;

        setWithdrawingId(request._id);
        setActionError("");
        try {
            const { data } = await axiosClient.put(`/swap-requests/${request._id}/withdraw`);
            onNotice(data.message);
        } catch (error) {
            setActionError(requestError(error, "We could not withdraw your swap request."));
        } finally {
            setWithdrawingId("");
            // A refusal usually means the request changed elsewhere, so show its real status.
            await load({ loading: false });
            // The Withdraw button is gone after the reload, so keep keyboard focus in this card.
            requestAnimationFrame(() => headingRef.current?.focus());
        }
    }

    const heading = <h2 id="swap-requests-heading" ref={headingRef} tabIndex={-1}>Swap requests</h2>;

    if (state.status === "loading") {
        return (
            <section className="card swap-requests-card" aria-labelledby="swap-requests-heading">
                {heading}
                <LoadingState label="Loading your swap requests..." />
            </section>
        );
    }

    if (state.status === "error") {
        return (
            <section className="card swap-requests-card" aria-labelledby="swap-requests-heading">
                {heading}
                <ErrorState message={state.message} onRetry={load} />
            </section>
        );
    }

    const { requests, completedByMe } = state;
    if (!hasSchedule && requests.length === 0 && completedByMe.length === 0) return null;

    return (
        <section className="card swap-requests-card" aria-labelledby="swap-requests-heading">
            {heading}
            {actionError && <Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}

            {requests.length === 0 ? (
                <EmptyState icon={ArrowLeftRight} title="No swap requests yet" description="Use See other groups to ask to move into another group with the same courses." />
            ) : (
                <ul className="swap-requests-list">
                    {requests.map((request) => {
                        const status = STATUS[request.status] ?? { label: request.status, badge: "" };
                        return (
                            <li key={request._id}>
                                <div className="swap-requests-row">
                                    <div>
                                        <strong>Group {request.currentGroup.groupNumber} → {request.desiredGroups.length === 1 ? "group" : "groups"} {groupList(request.desiredGroups)}</strong>
                                        <small>{formatTerm(request.academicTerm)} · Sent {formatDateTime(request.createdAt)}</small>
                                    </div>
                                    <span className={`badge ${status.badge}`.trim()}>{status.label}</span>
                                </div>
                                <p>{outcome(request)}</p>
                                <div className="swap-requests-actions">
                                    <Button className="btn-sm" onClick={() => setDetails({ request, completedByMe: false })}>Details</Button>
                                    {request.canWithdraw && (
                                        <Button
                                            className="btn-sm"
                                            loading={withdrawingId === request._id}
                                            disabled={Boolean(withdrawingId) && withdrawingId !== request._id}
                                            onClick={() => withdraw(request)}
                                        >
                                            Withdraw
                                        </Button>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}

            {completedByMe.length > 0 && (
                <>
                    <h3>Swaps you completed</h3>
                    <ul className="swap-requests-list">
                        {completedByMe.map((request) => (
                            <li key={request._id}>
                                <div className="swap-requests-row">
                                    <div>
                                        <strong>Group {request.completedIntoGroup?.groupNumber ?? "unknown"} → group {request.currentGroup.groupNumber}</strong>
                                        <small>{formatTerm(request.academicTerm)} · Completed {formatDateTime(request.completedAt)}</small>
                                    </div>
                                    <span className="badge badge-success">Completed</span>
                                </div>
                                <p>You completed another student's request and moved into group {request.currentGroup.groupNumber}.</p>
                                <div className="swap-requests-actions">
                                    <Button className="btn-sm" onClick={() => setDetails({ request, completedByMe: true })}>Details</Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </>
            )}

            {details && (() => {
                const { request } = details;
                const status = details.completedByMe ? STATUS.completed : (STATUS[request.status] ?? { label: request.status });
                return (
                    <Dialog open onClose={() => setDetails(null)} title={`Swap request · ${formatTerm(request.academicTerm)}`} size="lg">
                        <dl className="swap-requests-details">
                            <div><dt>Status</dt><dd>{status.label}</dd></div>
                            {details.completedByMe ? <>
                                <div><dt>You left</dt><dd>Group {request.completedIntoGroup?.groupNumber ?? "unknown"}</dd></div>
                                <div><dt>You joined</dt><dd>Group {request.currentGroup.groupNumber}</dd></div>
                                <div><dt>Completed</dt><dd>{formatDateTime(request.completedAt)}</dd></div>
                            </> : <>
                                <div><dt>Your group</dt><dd>Group {request.currentGroup.groupNumber}</dd></div>
                                <div><dt>Asked for</dt><dd>{request.desiredGroups.length === 1 ? "Group" : "Groups"} {groupList(request.desiredGroups)}</dd></div>
                                <div><dt>Sent</dt><dd>{formatDateTime(request.createdAt)}</dd></div>
                                <div><dt>Outcome</dt><dd>{outcome(request)}</dd></div>
                            </>}
                            <div><dt>Courses</dt><dd>{request.courseCodes.join(", ")}</dd></div>
                        </dl>
                        <h3 className="swap-requests-calendar-heading">
                            {details.completedByMe
                                ? `Group ${request.currentGroup.groupNumber} schedule when the request was sent`
                                : "Your schedule when you sent the request"}
                        </h3>
                        <GucCalendar sessions={request.currentSessions.map(toCalendarSession)} />
                    </Dialog>
                );
            })()}
        </section>
    );
}
