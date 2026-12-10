import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeftRight } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import GucCalendar from "../../components/GucCalendar.jsx";
import { ShowAll } from "../../components/patterns/Dashboard.jsx";
import { Alert, Button, Dialog, EmptyState, ErrorState, LoadingState, useConfirm } from "../../components/ui";
import { formatDateTime, formatTerm } from "../students/studentsShared.js";
import SwapWatches from "./SwapWatches.jsx";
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
 *
 * Sprint 3 (Member 7): it also holds the student's swap alerts (SwapWatches.jsx), and is the
 * destination of a swap_watch_match notification: `/student?swapRequest=<id>` opens that
 * request at the top of the card, completable if it still fits or with the reason it closed.
 */
export default function SwapRequestsCard({ hasSchedule, reloadKey, onChanged, onScheduleChange }) {
    const confirm = useConfirm();
    const [state, setState] = useState({ status: "loading" });
    const [withdrawingId, setWithdrawingId] = useState("");
    const [actionError, setActionError] = useState("");
    const [details, setDetails] = useState(null);
    const [confirmingId, setConfirmingId] = useState("");
    const [completingId, setCompletingId] = useState("");
    const headingRef = useRef(null);
    const sectionRef = useRef(null);
    const [searchParams, setSearchParams] = useSearchParams();
    const alertId = searchParams.get("swapRequest") ?? "";
    const [swapAlert, setSwapAlert] = useState({ status: "idle" });

    const load = useCallback(async ({ loading = true } = {}) => {
        if (loading) setState({ status: "loading" });
        try {
            const [mineResponse, eligibleResponse] = await Promise.all([
                axiosClient.get("/swap-requests/mine"),
                hasSchedule
                    ? axiosClient.get("/swap-requests/eligible")
                    : Promise.resolve({ data: { requests: [] } }),
            ]);
            setState({
                status: "ready",
                requests: mineResponse.data.requests,
                completedByMe: mineResponse.data.completedByMe,
                eligibleRequests: eligibleResponse.data.requests,
            });
        } catch (error) {
            setState({ status: "error", message: requestError(error, "We could not load your swap requests.") });
        }
    }, [hasSchedule]);

    useEffect(() => {
        load();
    }, [load, reloadKey]);

    // The request a swap alert points to. The server answers only for a student who was
    // alerted about it, and says whether it can still be completed and, if not, why.
    const loadAlert = useCallback(async ({ loading = true } = {}) => {
        if (!alertId) {
            setSwapAlert({ status: "idle" });
            return;
        }
        if (loading) setSwapAlert({ status: "loading" });
        try {
            const { data } = await axiosClient.get(`/swap-requests/${encodeURIComponent(alertId)}/alert`);
            setSwapAlert({ status: "ready", ...data });
        } catch (error) {
            setSwapAlert({ status: "error", message: requestError(error, "We could not open the swap request from your alert.") });
        }
    }, [alertId]);

    useEffect(() => {
        loadAlert();
    }, [loadAlert, reloadKey]);

    // Arriving from an alert lands on this card rather than the top of My schedule.
    useEffect(() => {
        if (!alertId) return;
        requestAnimationFrame(() => {
            sectionRef.current?.scrollIntoView({ block: "start" });
            headingRef.current?.focus({ preventScroll: true });
        });
    }, [alertId]);

    function dismissAlert() {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            next.delete("swapRequest");
            return next;
        }, { replace: true });
    }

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
            await axiosClient.put(`/swap-requests/${request._id}/withdraw`);
            onChanged();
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

    async function complete(request) {
        setCompletingId(request._id);
        setConfirmingId("");
        setActionError("");
        try {
            await axiosClient.post(`/swap-requests/${request._id}/complete`);
            // The alert has done its job; the completed swap now shows under Swaps you completed.
            if (request._id === alertId) dismissAlert();
            onChanged();
            onScheduleChange();
            await load({ loading: false });
        } catch (error) {
            setActionError(requestError(error, "We could not complete this swap."));
            await Promise.all([load({ loading: false }), loadAlert({ loading: false })]);
        } finally {
            setCompletingId("");
        }
    }

    const heading = <h2 id="swap-requests-heading" ref={headingRef} tabIndex={-1}>Swap requests</h2>;

    if (state.status === "loading") {
        return (
            <section className="card swap-requests-card" id="swap-requests" ref={sectionRef} aria-labelledby="swap-requests-heading">
                {heading}
                <LoadingState label="Loading your swap requests..." />
            </section>
        );
    }

    if (state.status === "error") {
        return (
            <section className="card swap-requests-card" id="swap-requests" ref={sectionRef} aria-labelledby="swap-requests-heading">
                {heading}
                <ErrorState message={state.message} onRetry={load} />
            </section>
        );
    }

    const { requests, completedByMe } = state;
    // The alerted request is shown once, in the alert panel, rather than twice.
    const alertedAvailable = swapAlert.status === "ready" && swapAlert.available ? swapAlert.request : null;
    const eligibleRequests = state.eligibleRequests.filter((request) => request._id !== alertedAvailable?._id);
    if (!hasSchedule && !alertId && requests.length === 0 && completedByMe.length === 0) return null;

    const completeControls = (request) => (
        <>
            <Button className="btn-sm" onClick={() => setDetails({ request, incoming: true })}>View schedule</Button>
            {confirmingId === request._id ? (
                <>
                    <span className="swap-requests-confirmation">Your complete schedule will exchange places with this student's.</span>
                    <Button className="btn-sm" onClick={() => setConfirmingId("")} disabled={Boolean(completingId)}>Cancel</Button>
                    <Button
                        className="btn-sm"
                        variant="primary"
                        loading={completingId === request._id}
                        disabled={Boolean(completingId)}
                        onClick={() => complete(request)}
                    >
                        Confirm swap
                    </Button>
                </>
            ) : (
                <Button className="btn-sm" onClick={() => setConfirmingId(request._id)} disabled={Boolean(completingId)}>
                    Complete this swap
                </Button>
            )}
        </>
    );

    return (
        <section className="card swap-requests-card" id="swap-requests" ref={sectionRef} aria-labelledby="swap-requests-heading">
            {heading}
            {actionError && <Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}

            {alertId && (
                <div className="swap-alert-panel" aria-labelledby="swap-alert-heading">
                    <div className="swap-requests-subhead">
                        <h3 id="swap-alert-heading">From your swap alert</h3>
                        <Button className="btn-sm" variant="tertiary" onClick={dismissAlert}>Close</Button>
                    </div>
                    {swapAlert.status === "loading" && <LoadingState label="Opening the swap request from your alert..." />}
                    {swapAlert.status === "error" && <Alert tone="error">{swapAlert.message}</Alert>}
                    {swapAlert.status === "ready" && (() => {
                        const { request } = swapAlert;
                        const status = STATUS[request.status] ?? { label: request.status, badge: "" };
                        return (
                            <>
                                {!swapAlert.available && (
                                    <Alert tone="warning">
                                        {request.status === "open"
                                            ? `This swap request can no longer be completed by you. ${swapAlert.reason ?? ""}`
                                            : `This swap request has closed. ${swapAlert.reason ?? ""}`}
                                    </Alert>
                                )}
                                <ul className="swap-requests-list">
                                    <li>
                                        <div className="swap-requests-row">
                                            <div>
                                                <strong>Group {request.currentGroup.groupNumber} → group{request.desiredGroups.length === 1 ? "" : "s"} {groupList(request.desiredGroups)}</strong>
                                                <small>{formatTerm(request.academicTerm)} · {request.status === "open" ? `Open until ${formatDateTime(request.swapDeadline)}` : `Sent ${formatDateTime(request.createdAt)}`}</small>
                                            </div>
                                            <span className={`badge ${swapAlert.available ? "badge-warning" : status.badge}`.trim()}>
                                                {swapAlert.available ? "Open" : request.status === "open" ? "Unavailable" : status.label}
                                            </span>
                                        </div>
                                        <p>
                                            {swapAlert.available
                                                ? "This request matches your swap alert. The requester is anonymous; review their schedule before completing the swap."
                                                : "The requester stays anonymous. Your swap alert keeps watching for other matching requests."}
                                        </p>
                                        <div className="swap-requests-actions">
                                            {swapAlert.available
                                                ? completeControls(request)
                                                : <Button className="btn-sm" onClick={() => setDetails({ request, incoming: true })}>View schedule</Button>}
                                        </div>
                                    </li>
                                </ul>
                            </>
                        );
                    })()}
                </div>
            )}

            {eligibleRequests.length > 0 && (
                <ShowAll items={eligibleRequests} label="requests you can complete">{(visible, button) => <>
                    <div className="swap-requests-subhead"><h3>Requests you can complete</h3>{button}</div>
                    <ul className="swap-requests-list">
                        {visible.map((request) => (
                            <li key={request._id}>
                                <div className="swap-requests-row">
                                    <div>
                                        <strong>Group {request.currentGroup.groupNumber} → group{request.desiredGroups.length === 1 ? "" : "s"} {groupList(request.desiredGroups)}</strong>
                                        <small>{formatTerm(request.academicTerm)} · Open until {formatDateTime(request.swapDeadline)}</small>
                                    </div>
                                    <span className="badge badge-warning">Open</span>
                                </div>
                                <p>The requester is anonymous. Their full schedule is available to review before completing the swap.</p>
                                <div className="swap-requests-actions">
                                    {completeControls(request)}
                                </div>
                            </li>
                        ))}
                    </ul>
                </>}</ShowAll>
            )}

            <SwapWatches hasSchedule={hasSchedule} reloadKey={reloadKey} onSaved={() => load({ loading: false })} />

            {requests.length === 0 ? (
                eligibleRequests.length === 0
                    ? <EmptyState icon={ArrowLeftRight} title="No swap requests yet" description="Use See other groups to ask to move into another group with the same courses, or watch groups above to be alerted when a matching swap opens." />
                    : <p className="swap-requests-muted">You have not submitted a swap request yet.</p>
            ) : (
                <ShowAll items={requests} label="of your swap requests">{(visible, button) => <>
                    <div className="swap-requests-subhead"><h3>Your requests</h3>{button}</div>
                    <ul className="swap-requests-list">
                        {visible.map((request) => {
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
                </>}</ShowAll>
            )}

            {completedByMe.length > 0 && (
                <ShowAll items={completedByMe} label="swaps you completed">{(visible, button) => <>
                    <div className="swap-requests-subhead"><h3>Swaps you completed</h3>{button}</div>
                    <ul className="swap-requests-list">
                        {visible.map((request) => (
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
                </>}</ShowAll>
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
                            </> : details.incoming ? <>
                                <div><dt>Requester group</dt><dd>Group {request.currentGroup.groupNumber}</dd></div>
                                <div><dt>Asked for</dt><dd>{request.desiredGroups.length === 1 ? "Group" : "Groups"} {groupList(request.desiredGroups)}</dd></div>
                                <div><dt>Sent</dt><dd>{formatDateTime(request.createdAt)}</dd></div>
                                <div><dt>Open until</dt><dd>{formatDateTime(request.swapDeadline)}</dd></div>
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
                                : details.incoming
                                    ? "Requester's schedule when they sent the request"
                                    : "Your schedule when you sent the request"}
                        </h3>
                        <GucCalendar sessions={request.currentSessions.map(toCalendarSession)} />
                    </Dialog>
                );
            })()}
        </section>
    );
}
