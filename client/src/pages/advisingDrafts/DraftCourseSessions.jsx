import { useEffect, useMemo, useRef, useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, useConfirm } from "../../components/ui";
import {
    SESSION_GROUPS,
    STALE_STATUS,
    STALE_TEXT,
    findChoiceClashes,
    formatRemaining,
    formatSessionTime,
    meetingsOf,
    requestError,
} from "./advisingDraftsShared.js";

const EMPTY_CHOICE = { lectureSlot: "", tutorialSlot: "", labSlot: "" };

// The sessions currently assigned to this course, as { lectureSlot, tutorialSlot, labSlot }.
function assignedChoice(sessions, offeringId) {
    const choice = { ...EMPTY_CHOICE };
    for (const session of sessions) {
        if (session.offeringId !== offeringId) continue;
        const group = SESSION_GROUPS.find((item) => item.type === session.type);
        if (group) choice[group.field] = session.groupSlotId ?? session.slotId;
    }
    return choice;
}

/**
 * Req 75: a chosen course's lecture, tutorial and lab sessions with their remaining seats.
 * Full sessions stay listed so the advisor sees why they can't be used.
 *
 * Req 76: when `canAssign`, each list can be chosen from and "Assign sessions" reserves the
 * student's seats. Req 77: once a course has sessions, choosing others lists the changes, and
 * "Save session changes" moves each seat in one step. Req 78: "Remove" beside an assigned session,
 * "Remove all sessions", or choosing "No …" releases seats, after a confirmation. The server
 * repeats every check; the clash warning here is early feedback only.
 */
export default function DraftCourseSessions({
    scheduleId,
    offeringId,
    courseCode,
    draft,
    canAssign = false,
    assignHint = "",
    busy = false,
    onAssign,
    onReload,
    onDirtyChange,
    onPreviewChange,
}) {
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);
    // Keyed on the assigned values, so a draft write for another course keeps this course's unassigned choice.
    const savedKey = JSON.stringify(assignedChoice(draft.sessions, offeringId));
    const saved = useMemo(() => JSON.parse(savedKey), [savedKey]);
    const [choice, setChoice] = useState(saved);
    const [assigning, setAssigning] = useState(false);
    const [assignError, setAssignError] = useState({ message: "", stale: false });
    const confirm = useConfirm();
    const assigningRef = useRef(false);

    useEffect(() => {
        setChoice(saved);
    }, [saved.lectureSlot, saved.tutorialSlot, saved.labSlot]);

    // Seats change whenever the draft is written, so they reload along with it.
    useEffect(() => {
        const controller = new AbortController();
        setState((current) => (current.status === "ready" ? current : { status: "loading" }));
        axiosClient.get(`/advising-schedules/${scheduleId}/offerings/${offeringId}/sessions`, { signal: controller.signal })
            .then(({ data }) => setState({ status: "ready", data }))
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setState({ status: "error", message: requestError(error, `We could not load the sessions of ${courseCode}.`) });
                }
            });
        return () => controller.abort();
    }, [courseCode, offeringId, reloadKey, scheduleId, draft.updatedAt]);

    const dirty = SESSION_GROUPS.some(({ field }) => choice[field] !== saved[field]);
    useEffect(() => {
        onDirtyChange?.(offeringId, canAssign && dirty);
    }, [canAssign, dirty, offeringId, onDirtyChange]);
    useEffect(() => () => onDirtyChange?.(offeringId, false), [offeringId, onDirtyChange]);

    // The chosen sessions, drawn in the page's weekly diagram before they are assigned.
    useEffect(() => {
        if (!onPreviewChange) return;
        if (state.status !== "ready" || !canAssign || !dirty) {
            onPreviewChange(offeringId, null);
            return;
        }
        const preview = SESSION_GROUPS.flatMap(({ key, type, field }) => {
            const session = state.data[key].find((item) => item.slotId === choice[field]);
            if (!session) return [];
            return meetingsOf(session).map((meeting) => ({
                offeringId,
                courseCode,
                type,
                groupNumber: session.groupNumber,
                slotId: meeting.slotId ?? session.slotId,
                day: meeting.day,
                startTime: meeting.startTime,
                endTime: meeting.endTime,
                room: meeting.room,
                isBiweekly: meeting.isBiweekly ?? session.isBiweekly,
            }));
        });
        onPreviewChange(offeringId, preview);
    }, [canAssign, choice, courseCode, dirty, offeringId, onPreviewChange, state]);
    useEffect(() => () => onPreviewChange?.(offeringId, null), [offeringId, onPreviewChange]);

    const clashes = useMemo(() => {
        if (state.status !== "ready" || !canAssign) return [];
        const others = draft.sessions.filter((session) => session.offeringId !== offeringId);
        return findChoiceClashes(state.data, choice, courseCode, others);
    }, [canAssign, choice, courseCode, draft.sessions, offeringId, state]);

    if (state.status === "loading") return <p className="draft-note" role="status">Loading sessions...</p>;
    if (state.status === "error") {
        return <Alert tone="error" action={<Button className="btn-sm" onClick={() => setReloadKey((key) => key + 1)}>Try again</Button>}>{state.message}</Alert>;
    }

    // `choose(null)` puts every type back to what is saved.
    function choose(field, slotId) {
        if (assigningRef.current || busy) return;
        setAssignError({ message: "", stale: false });
        setChoice((current) => (field === null ? saved : { ...current, [field]: slotId }));
    }

    // Req 78: releasing a seat lets another student take it, so every removal asks first.
    async function confirmRemovals(next) {
        const removed = SESSION_GROUPS.filter(({ field }) => saved[field] && !next[field]);
        if (removed.length === 0) return true;
        const names = removed.map(({ key, type, field }) => {
            const session = state.data[key].find((item) => item.slotId === saved[field]);
            return session ? `${type} group ${session.groupNumber}` : type;
        });
        const one = removed.length === 1;
        return confirm({
            title: one ? `Remove ${courseCode} ${names[0]}?` : `Remove ${removed.length} ${courseCode} sessions?`,
            message: `${one ? "" : `This removes ${names.join(", ")}. `}${draft.student.fullName}'s ${one ? "seat is" : "seats are"} released straight away, so another student can take ${one ? "it" : "them"}. ${courseCode} stays in the draft.`,
            confirmLabel: one ? "Remove session" : "Remove sessions",
            danger: true,
        });
    }

    async function assign(next = choice) {
        if (assigningRef.current || busy) return;
        assigningRef.current = true;
        setAssignError({ message: "", stale: false });
        try {
            if (!(await confirmRemovals(next))) return;
            setAssigning(true);
            await onAssign(offeringId, {
                lectureSlot: next.lectureSlot || null,
                tutorialSlot: next.tutorialSlot || null,
                labSlot: next.labSlot || null,
            });
        } catch (error) {
            const message = requestError(error, `We could not assign the sessions of ${courseCode}.`);
            setAssignError({ message, stale: error.response?.status === STALE_STATUS && message.startsWith(STALE_TEXT) });
            // A full or deleted session means the seats on screen are out of date.
            if (error.response) setReloadKey((key) => key + 1);
        } finally {
            assigningRef.current = false;
            setAssigning(false);
        }
    }

    const { offering } = state.data;
    const hasAny = SESSION_GROUPS.some(({ key }) => state.data[key].length > 0);
    const nothingChosen = SESSION_GROUPS.every(({ field }) => !choice[field]);
    const assignedCount = SESSION_GROUPS.filter(({ field }) => saved[field]).length;
    const hadAssigned = assignedCount > 0;

    // Req 77: what saving will change, for a course that already has sessions.
    const groupOf = (key, slotId) => {
        if (!slotId) return "none";
        const session = state.data[key].find((item) => item.slotId === slotId);
        return session ? `group ${session.groupNumber}` : "a session that no longer exists";
    };
    const pendingChanges = hadAssigned && dirty
        ? SESSION_GROUPS.filter(({ field }) => choice[field] !== saved[field])
            .map(({ key, type, field }) => ({ type, from: groupOf(key, saved[field]), to: groupOf(key, choice[field]) }))
        : [];
    const actionLabel = nothingChosen && hadAssigned ? "Remove sessions" : hadAssigned ? "Save session changes" : "Assign sessions";

    return (
        <div className="draft-sessions">
            {offering.instructors.length > 0 && (
                <p className="draft-note">Taught by {offering.instructors.map((instructor) => instructor.fullName).join(", ")}</p>
            )}
            <div className="draft-session-groups">
                {SESSION_GROUPS.map(({ key, label, type, field }) => {
                    const sessions = state.data[key];
                    const groupName = `draft-${offeringId}-${field}`;
                    const list = sessions.length === 0 ? <p className="muted">None offered</p> : (
                        <ul className="draft-session-list">
                            {canAssign && (
                                <li>
                                    <label className="draft-session-option">
                                        <input type="radio" name={groupName} value="" checked={!choice[field]} onChange={() => choose(field, "")} />
                                        <span>No {type}</span>
                                    </label>
                                </li>
                            )}
                            {sessions.map((session) => {
                                const isSaved = saved[field] === session.slotId;
                                // A full session can't take this student, unless they already hold a seat in it.
                                const disabled = session.isFull && !isSaved;
                                const details = (
                                    <span className="draft-session-text">
                                        <span>
                                            <strong>Group {session.groupNumber}</strong> · {formatSessionTime(session)}
                                            {session.isBiweekly && !(session.meetings?.length > 1) && " · Every other week"}
                                            {isSaved && <> <span className="badge badge-accent">Assigned</span></>}
                                        </span>
                                        <small>
                                            {[...new Set(meetingsOf(session).map((meeting) => meeting.room))].join(", ")} · {session.isFull
                                                ? <span className="badge badge-danger">Full</span>
                                                : formatRemaining(session)}
                                            {session.isShort && <> · <span className="badge badge-warning">Meets less often than the course needs</span></>}
                                        </small>
                                    </span>
                                );
                                return (
                                    <li key={session.slotId} className={canAssign ? "draft-session-item" : undefined}>
                                        {canAssign ? (
                                            <label className={`draft-session-option${disabled ? " is-disabled" : ""}`}>
                                                <input
                                                    type="radio"
                                                    name={groupName}
                                                    value={session.slotId}
                                                    checked={choice[field] === session.slotId}
                                                    disabled={disabled}
                                                    onChange={() => choose(field, session.slotId)}
                                                />
                                                {details}
                                            </label>
                                        ) : details}
                                        {/* Req 78: remove one assigned session, outside the label so it can't pick the radio. */}
                                        {canAssign && isSaved && !dirty && (
                                            <Button
                                                className="btn-sm"
                                                disabled={assigning}
                                                aria-label={`Remove ${courseCode} ${type} group ${session.groupNumber}`}
                                                onClick={() => assign({ ...saved, [field]: "" })}
                                            >
                                                Remove
                                            </Button>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    );
                    return canAssign && sessions.length > 0 ? (
                        <fieldset key={key} className="draft-session-fieldset" disabled={busy || assigning}>
                            <legend>{label}</legend>
                            {list}
                        </fieldset>
                    ) : (
                        <section key={key} aria-label={`${courseCode} ${label.toLowerCase()}`}>
                            <h4>{label}</h4>
                            {list}
                        </section>
                    );
                })}
            </div>

            {clashes.length > 0 && (
                <Alert tone="warning">
                    {clashes.length === 1 ? clashes[0] : <ul className="draft-clash-list">{clashes.map((text) => <li key={text}>{text}</li>)}</ul>}
                </Alert>
            )}
            {assignError.message && (
                <Alert tone="error" action={assignError.stale && onReload ? <Button className="btn-sm" onClick={onReload}>Reload draft</Button> : undefined}>
                    {assignError.message}
                </Alert>
            )}

            {pendingChanges.length > 0 && (
                <div className="draft-change-summary">
                    <h4>Changes to save</h4>
                    <ul>
                        {pendingChanges.map(({ type, from, to }) => (
                            <li key={type}><span className="draft-change-type">{type}</span>: {from} → {to}</li>
                        ))}
                    </ul>
                </div>
            )}

            {hasAny && (canAssign ? (
                <div className="draft-assign-actions">
                    <Button
                        variant="primary"
                        className="btn-sm"
                        loading={assigning}
                        disabled={busy || !dirty || clashes.length > 0}
                        onClick={() => assign()}
                    >
                        {actionLabel}
                    </Button>
                    {dirty && <Button className="btn-sm" disabled={busy || assigning} onClick={() => choose(null)}>Undo changes</Button>}
                    {!dirty && assignedCount > 1 && (
                        <Button className="btn-sm" disabled={busy || assigning} onClick={() => assign(EMPTY_CHOICE)}>Remove all sessions</Button>
                    )}
                    <span className="draft-note">
                        {clashes.length > 0
                            ? "Choose sessions that don't overlap."
                            : !dirty
                                ? (hadAssigned ? "Choose another session to change it, or remove it." : "Choose a session of each type the course needs.")
                                : hadAssigned
                                    ? "Each old seat is released and the new one reserved together when you save."
                                    : "Your choices show in the weekly schedule below. Assigning reserves the student's seats."}
                    </span>
                </div>
            ) : assignHint && <p className="draft-note">{assignHint}</p>)}
        </div>
    );
}
