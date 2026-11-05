import { useEffect, useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button } from "../../components/ui";
import { SESSION_GROUPS, formatRemaining, formatSessionTime, requestError } from "./advisingDraftsShared.js";

/**
 * Req 75: a chosen course's lecture, tutorial and lab sessions with their remaining seats.
 * Full sessions stay listed so the advisor sees why they can't be used.
 */
export default function DraftCourseSessions({ scheduleId, offeringId, courseCode }) {
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        setState({ status: "loading" });
        axiosClient.get(`/advising-schedules/${scheduleId}/offerings/${offeringId}/sessions`, { signal: controller.signal })
            .then(({ data }) => setState({ status: "ready", data }))
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setState({ status: "error", message: requestError(error, `We could not load the sessions of ${courseCode}.`) });
                }
            });
        return () => controller.abort();
    }, [courseCode, offeringId, reloadKey, scheduleId]);

    if (state.status === "loading") return <p className="draft-note" role="status">Loading sessions...</p>;
    if (state.status === "error") {
        return <Alert tone="error" action={<Button className="btn-sm" onClick={() => setReloadKey((key) => key + 1)}>Try again</Button>}>{state.message}</Alert>;
    }

    const { offering } = state.data;
    return (
        <div className="draft-sessions">
            {offering.instructors.length > 0 && (
                <p className="draft-note">Taught by {offering.instructors.map((instructor) => instructor.fullName).join(", ")}</p>
            )}
            <div className="draft-session-groups">
                {SESSION_GROUPS.map(({ key, label }) => (
                    <section key={key} aria-label={`${courseCode} ${label.toLowerCase()}`}>
                        <h4>{label}</h4>
                        {state.data[key].length === 0 ? <p className="muted">None offered</p> : (
                            <ul className="draft-session-list">
                                {state.data[key].map((session) => (
                                    <li key={session.slotId}>
                                        <span>
                                            <strong>Group {session.groupNumber}</strong> · {formatSessionTime(session)}
                                            {session.isBiweekly && " · Every other week"}
                                        </span>
                                        <small>
                                            {session.room} · {session.isFull
                                                ? <span className="badge badge-danger">Full</span>
                                                : formatRemaining(session)}
                                        </small>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                ))}
            </div>
        </div>
    );
}
