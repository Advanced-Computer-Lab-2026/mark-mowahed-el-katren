import { useCallback, useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import GucCalendar from "../../components/GucCalendar.jsx";
import { ShowAll } from "../../components/patterns/Dashboard.jsx";
import { Alert, Button, Dialog, EmptyState, ErrorState, LoadingState, useConfirm } from "../../components/ui";
import { formatDateTime, formatTerm } from "../students/studentsShared.js";

/**
 * Personalized swap availability alerts (Sprint 3, Member 7). A normal student saves the groups
 * they would like to move into before any matching swap request exists; Member 4's matching
 * service alerts them once when another student opens a request that fits both ways.
 * Contract: docs/architecture.md, "Personalized swap availability alerts".
 */

const STATE = {
    watching: { label: "Watching", badge: "badge-success" },
    needs_update: { label: "Needs update", badge: "badge-warning" },
    expired: { label: "Expired", badge: "" },
    cancelled: { label: "Cancelled", badge: "" },
};

function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

function groupList(groups) {
    return groups.map((group) => group.groupNumber).join(", ");
}

function groupWord(groups) {
    return groups.length === 1 ? "group" : "groups";
}

function toCalendarSession(session) {
    return { ...session, course: session.courseCode, type: session.type.charAt(0).toUpperCase() + session.type.slice(1) };
}

/** What a watch does now, in one sentence. */
function explanation(watch) {
    switch (watch.status) {
        case "watching":
            return `You will be alerted when a student in ${groupWord(watch.desiredGroups)} ${groupList(watch.desiredGroups)} opens a swap that accepts group ${watch.currentGroup.groupNumber} with exactly your courses. Active until ${formatDateTime(watch.swapDeadline)}.`;
        case "needs_update":
            return "Your group or courses changed after you saved this alert, so it cannot match anything. Edit it to choose the groups again.";
        case "expired":
            return `The swap deadline passed on ${formatDateTime(watch.swapDeadline)}, so this alert no longer matches.`;
        case "cancelled":
            return `You stopped watching on ${formatDateTime(watch.cancelledAt)}.`;
        default:
            return "";
    }
}

/**
 * Create or edit a watch. The choices are the same groups "See other groups" offers (Req 34):
 * published groups this term with exactly the student's courses. The server checks them again.
 */
function WatchDialog({ watch, onClose, onSaved }) {
    const editing = Boolean(watch);
    const [state, setState] = useState({ status: "loading" });
    const [selection, setSelection] = useState([]);
    const [showSelectionError, setShowSelectionError] = useState(false);
    const [failure, setFailure] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const { data } = await axiosClient.get("/schedules/me/swap-options");
                if (cancelled) return;
                const optionIds = new Set(data.options.map((option) => String(option.scheduleGroupId)));
                // A watched group that is no longer an option is dropped rather than resubmitted.
                setSelection(editing
                    ? watch.desiredGroups.map((group) => String(group.scheduleGroup)).filter((id) => optionIds.has(id))
                    : []);
                setState({ status: "ready", options: data.options, term: data.academicTerm });
            } catch (error) {
                if (!cancelled) setState({ status: "error", message: requestError(error, "We could not load the groups you can watch.") });
            }
        })();
        return () => { cancelled = true; };
    }, [editing, watch]);

    function toggle(groupId) {
        setShowSelectionError(false);
        setSelection((current) => (current.includes(groupId)
            ? current.filter((id) => id !== groupId)
            : [...current, groupId]));
    }

    async function submit(event) {
        event.preventDefault();
        setFailure("");
        if (selection.length === 0) {
            setShowSelectionError(true);
            return;
        }
        setSaving(true);
        try {
            const { data } = editing
                ? await axiosClient.put(`/swap-requests/watches/${watch._id}`, { desiredGroupIds: selection })
                : await axiosClient.post("/swap-requests/watches", {
                    desiredGroupIds: selection,
                    academicTermId: state.term?._id ?? state.term,
                });
            onSaved(data);
        } catch (error) {
            setFailure(requestError(error, "We could not save your swap alert."));
        } finally {
            setSaving(false);
        }
    }

    const termId = state.term?._id ?? state.term;
    const deadlinePassed = state.term?.swapDeadline && new Date(state.term.swapDeadline).getTime() < Date.now();
    const otherTerm = editing && termId && String(termId) !== String(watch.academicTerm?._id ?? watch.academicTerm);
    const canSubmit = state.status === "ready" && state.options.length > 0 && !deadlinePassed && !otherTerm;

    return (
        <Dialog
            open
            onClose={onClose}
            title={editing ? "Edit swap alert" : "Watch for a swap"}
            size="lg"
            busy={saving}
            footer={canSubmit && <>
                <Button onClick={onClose} disabled={saving}>Cancel</Button>
                <Button variant="primary" type="submit" form="swap-watch-form" loading={saving}>
                    {editing ? "Save changes" : "Save alert"}
                </Button>
            </>}
        >
            {state.status === "loading" && <LoadingState label="Loading the groups you can watch..." />}
            {state.status === "error" && <Alert tone="error">{state.message}</Alert>}
            {state.status === "ready" && (
                <>
                    {failure && <Alert tone="error">{failure}</Alert>}
                    {state.options.length === 0 ? (
                        <EmptyState title="No other groups" description="No other group this term has exactly the same courses as your schedule, so there is nothing to watch for." />
                    ) : deadlinePassed ? (
                        <Alert tone="warning">
                            The swap deadline for {formatTerm(state.term)} was {formatDateTime(state.term.swapDeadline)}, so swap alerts can no longer be saved.
                        </Alert>
                    ) : otherTerm ? (
                        <Alert tone="info">
                            This alert belongs to {formatTerm(watch.academicTerm)}, which is no longer your current schedule. Stop watching it instead.
                        </Alert>
                    ) : (
                        <form id="swap-watch-form" className="my-schedule-form" noValidate onSubmit={submit}>
                            <p className="muted">
                                Choose the groups you would like to move into. When a student in one of them opens a swap request that accepts your group, you get one alert in your inbox and by email, with a link straight to the request. No request is sent on your behalf.
                            </p>
                            <div className="swap-watch-options">
                                {state.options.map((option, index) => {
                                    const id = String(option.scheduleGroupId);
                                    return (
                                        <section key={id} aria-label={`Group ${option.groupNumber}`}>
                                            <label className="my-schedule-swap-check">
                                                <input
                                                    data-autofocus={index === 0 ? true : undefined}
                                                    type="checkbox"
                                                    checked={selection.includes(id)}
                                                    onChange={() => toggle(id)}
                                                />
                                                <h3>Group {option.groupNumber}</h3>
                                            </label>
                                            <details>
                                                <summary>Show group {option.groupNumber}'s timetable</summary>
                                                <GucCalendar sessions={option.sessions.map(toCalendarSession)} />
                                            </details>
                                        </section>
                                    );
                                })}
                            </div>
                            <p className={showSelectionError ? "field-error" : "muted"} role="status">
                                {showSelectionError ? "Choose at least one group." : `${selection.length} selected`}
                            </p>
                        </form>
                    )}
                </>
            )}
        </Dialog>
    );
}

/**
 * The "Swap alerts" part of the Swap requests card: list, create, edit and cancel. It works
 * with zero matching requests; that is the point of a watch. `onSaved` lets the card reload
 * Requests you can complete, because a new watch can match a request that is already open.
 */
export default function SwapWatches({ hasSchedule, reloadKey, onSaved }) {
    const confirm = useConfirm();
    const [state, setState] = useState({ status: "loading" });
    const [dialog, setDialog] = useState(null);
    const [cancellingId, setCancellingId] = useState("");
    const [actionError, setActionError] = useState("");
    const [notice, setNotice] = useState("");

    const load = useCallback(async ({ loading = true } = {}) => {
        if (loading) setState({ status: "loading" });
        try {
            const { data } = await axiosClient.get("/swap-requests/watches");
            setState({ status: "ready", watches: data.watches });
        } catch (error) {
            setState({ status: "error", message: requestError(error, "We could not load your swap alerts.") });
        }
    }, []);

    useEffect(() => {
        load();
    }, [load, reloadKey]);

    async function cancel(watch) {
        const confirmed = await confirm({
            title: "Stop watching for a swap?",
            message: `You will no longer be alerted when a student in ${groupWord(watch.desiredGroups)} ${groupList(watch.desiredGroups)} opens a matching swap request. Alerts you already received stay in your inbox.`,
            confirmLabel: "Stop watching",
            danger: true,
        });
        if (!confirmed) return;

        setCancellingId(watch._id);
        setActionError("");
        setNotice("");
        try {
            await axiosClient.put(`/swap-requests/watches/${watch._id}/cancel`);
        } catch (error) {
            setActionError(requestError(error, "We could not cancel your swap alert."));
        } finally {
            setCancellingId("");
            await load({ loading: false });
        }
    }

    function saved(data) {
        setDialog(null);
        setActionError("");
        setNotice(data?.matchesNow > 0 ? data.message : "");
        load({ loading: false });
        onSaved?.();
    }

    const subhead = (button, canCreate) => (
        <div className="swap-requests-subhead">
            <h3>Swap alerts</h3>
            <div className="swap-requests-actions">
                {button}
                {canCreate && <Button className="btn-sm" icon={BellRing} onClick={() => setDialog({ watch: null })}>Watch groups</Button>}
            </div>
        </div>
    );

    if (state.status === "loading") {
        return <div className="swap-watches">{subhead(null, false)}<LoadingState label="Loading your swap alerts..." /></div>;
    }
    if (state.status === "error") {
        return <div className="swap-watches">{subhead(null, false)}<ErrorState message={state.message} onRetry={load} /></div>;
    }

    const { watches } = state;
    if (!hasSchedule && watches.length === 0) return null;

    // One active watch per term: while one can still be edited, the button is on that row instead.
    const canCreate = hasSchedule && !watches.some((watch) => watch.canEdit);

    return (
        <div className="swap-watches">
            {actionError && <Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}
            {notice && <Alert tone="success" onDismiss={() => setNotice("")}>{notice}</Alert>}

            {watches.length === 0 ? (
                <>
                    {subhead(null, canCreate)}
                    <p className="swap-requests-muted">
                        No swap alerts. Watch the groups you would like to move into, and you will be alerted as soon as a student there opens a swap that fits your schedule.
                    </p>
                </>
            ) : (
                <ShowAll items={watches} label="swap alerts">{(visible, button) => <>
                    {subhead(button, canCreate)}
                    <ul className="swap-requests-list">
                        {visible.map((watch) => {
                            const status = STATE[watch.status] ?? { label: watch.status, badge: "" };
                            return (
                                <li key={watch._id}>
                                    <div className="swap-requests-row">
                                        <div>
                                            <strong>Group {watch.currentGroup.groupNumber} → watching {groupWord(watch.desiredGroups)} {groupList(watch.desiredGroups)}</strong>
                                            <small>{formatTerm(watch.academicTerm)} · Saved {formatDateTime(watch.updatedAt ?? watch.createdAt)}</small>
                                        </div>
                                        <span className={`badge ${status.badge}`.trim()}>{status.label}</span>
                                    </div>
                                    <p>{explanation(watch)}</p>
                                    {(watch.canEdit || watch.canCancel) && (
                                        <div className="swap-requests-actions">
                                            {watch.canEdit && (
                                                <Button className="btn-sm" onClick={() => setDialog({ watch })} disabled={Boolean(cancellingId)}>
                                                    Edit groups
                                                </Button>
                                            )}
                                            {watch.canCancel && (
                                                <Button
                                                    className="btn-sm"
                                                    loading={cancellingId === watch._id}
                                                    disabled={Boolean(cancellingId) && cancellingId !== watch._id}
                                                    onClick={() => cancel(watch)}
                                                >
                                                    Stop watching
                                                </Button>
                                            )}
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </>}</ShowAll>
            )}

            {dialog && <WatchDialog watch={dialog.watch} onClose={() => setDialog(null)} onSaved={saved} />}
        </div>
    );
}
