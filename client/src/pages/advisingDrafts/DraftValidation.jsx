import { useEffect, useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button } from "../../components/ui";
import { formatDateTime } from "../students/studentsShared.js";
import { requestError } from "./advisingDraftsShared.js";
import "./AdvisingDrafts.css";

// Groups in the order a person would fix them; the API sends issues in the same order.
const GROUPS = [
    { label: "Offerings", codes: ["unpublished"] },
    { label: "Mandatory courses", codes: ["missing_mandatory"] },
    { label: "Bachelor project", codes: ["bachelor_project"] },
    { label: "Prerequisites", codes: ["prerequisite"] },
    { label: "Credit hours", codes: ["credit_hours"] },
    { label: "Sessions", codes: ["missing_session", "session_missing"] },
    { label: "Timetable clashes", codes: ["clash"] },
    { label: "Capacity", codes: ["capacity"] },
    { label: "For information", codes: ["mandatory_not_offered"] },
];

function summary(result) {
    const information = result.issues.length - result.blockingCount;
    if (result.issues.length === 0) return "No issues found. Every check passed for the saved draft.";
    const parts = [];
    if (result.blockingCount > 0) parts.push(`${result.blockingCount} ${result.blockingCount === 1 ? "issue blocks" : "issues block"} this draft`);
    if (information > 0) parts.push(`${information} for information`);
    return `${parts.join(", ")}.`;
}

/**
 * Req 79: every validation issue in the saved advising schedule. Reloads when `savedAt`
 * changes. `stale` says the page has unsaved changes the result doesn't cover yet.
 * `onChecked(result | null)` reports each result (null while checking or after a failure), so
 * Req 80's "Mark ready for student review" can explain why it isn't available.
 */
export default function DraftValidation({ scheduleId, savedAt, stale = false, headingLevel = 2, onChecked, onIssueSelect }) {
    const [state, setState] = useState({ status: "loading" });
    const [retryKey, setRetryKey] = useState(0);
    const Heading = `h${headingLevel}`;
    const GroupHeading = `h${headingLevel + 1}`;
    const headingId = `draft-validation-${scheduleId}`;

    useEffect(() => {
        const controller = new AbortController();
        setState((current) => (current.status === "ready" ? { ...current, refreshing: true } : { status: "loading" }));
        axiosClient.get(`/advising-schedules/${scheduleId}/validation`, { signal: controller.signal })
            .then(({ data }) => setState({ status: "ready", result: data }))
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setState({ status: "error", message: requestError(error, "We could not check this draft.") });
                }
            });
        return () => controller.abort();
    }, [retryKey, savedAt, scheduleId]);

    useEffect(() => {
        onChecked?.(state.status === "ready" && !state.refreshing ? state.result : null);
    }, [onChecked, state]);

    return (
        <section className="draft-validation" aria-labelledby={headingId}>
            <Heading id={headingId}>Validation</Heading>
            {state.status === "loading" && <p className="draft-note" role="status">Checking the draft...</p>}
            {state.status === "error" && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={() => setRetryKey((key) => key + 1)}>Try again</Button>}>{state.message}</Alert>
            )}
            {state.status === "ready" && <>
                <p className={state.result.blockingCount > 0 ? "draft-validation-summary has-blocking" : "draft-validation-summary"} role="status">
                    {summary(state.result)}
                </p>
                {stale && <Alert tone="info">These issues are for the saved draft. Save to check your changes.</Alert>}
                {GROUPS.map(({ label, codes }) => {
                    const issues = state.result.issues.filter((item) => codes.includes(item.code));
                    if (issues.length === 0) return null;
                    return (
                        <div className="draft-issue-group" key={label}>
                            <GroupHeading>{label}</GroupHeading>
                            <ul className="draft-issues">
                                {issues.map((item, index) => (
                                    <li key={`${item.code}-${index}`}>
                                        <span className={item.blocking ? "badge badge-danger" : "badge"}>{item.blocking ? "Blocking" : "Information"}</span>
                                        {onIssueSelect && item.offeringId
                                            ? <button type="button" className="draft-issue-link" onClick={() => onIssueSelect(item)}>{item.message}</button>
                                            : <span>{item.message}</span>}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    );
                })}
                <p className="draft-note">Checked {formatDateTime(state.result.checkedAt)}.</p>
            </>}
        </section>
    );
}
