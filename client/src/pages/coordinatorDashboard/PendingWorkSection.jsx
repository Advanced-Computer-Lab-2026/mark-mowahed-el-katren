import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Panel, ShowAll } from "../../components/patterns/Dashboard.jsx";
import { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import { Alert, Button, EmptyState, LoadingState } from "../../components/ui";
import { formatDateTime, workflowBadgeClass } from "../students/studentsShared.js";
import "./PendingWorkSection.css";

// Req 122: every student's workflow status, blocking step and requests awaiting action,
// grouped by student type, request type or advisor. The groups stay collapsed; the panel doesn't.

const GROUP_BY_OPTIONS = [
    ["studentType", "Student type"],
    ["requestType", "Request type"],
    ["advisor", "Advisor"],
];

function directoryLink(filter) {
    if (!filter) return null;
    const params = new URLSearchParams(filter);
    return `/staff/students?${params.toString()}`;
}

function GroupDisclosure({ group }) {
    const link = directoryLink(group.filter);
    return (
        <details className="pending-work-group">
            <summary className="pending-work-group-row">
                <span className="pending-work-group-label">{group.label}</span>
                <span className="pending-work-group-count">{group.count}</span>
                {group.awaitingAction > 0 && (
                    <span className="badge badge-warning">{group.awaitingAction} awaiting action</span>
                )}
                <ChevronRight className="pending-work-group-chevron" size={16} aria-hidden="true" />
            </summary>
            <ShowAll items={group.students} label={`students in ${group.label}`}>{(visible, button) => <>
            {button && <div className="pending-work-group-more">{button}</div>}
            <ul className="pending-work-students">
                {visible.map((student) => (
                    <li key={student._id}>
                        <div className="pending-work-student-name">
                            {student.fullName}
                            <small>{student.studentId}</small>
                        </div>
                        <span className={workflowBadgeClass(student.workflowStatus)}>{student.workflowStatus}</span>
                        <span className="pending-work-blocking">{student.blockingStep}</span>
                        <span className="pending-work-updated">{formatDateTime(student.lastUpdatedAt)}</span>
                    </li>
                ))}
            </ul>
            </>}</ShowAll>
            {link && (
                <div className="pending-work-group-actions">
                    <Link to={link}>Open in the student directory</Link>
                </div>
            )}
        </details>
    );
}

export default function PendingWorkSection() {
    const [groupBy, setGroupBy] = useState("studentType");
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [retryKey, setRetryKey] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        async function load() {
            try {
                const response = await axiosClient.get("/pending-work", { params: { groupBy }, signal });
                if (!signal.aborted) {
                    setData(response.data);
                    setError("");
                }
            } catch (failure) {
                if (!signal.aborted) setError(failure.response?.data?.message || "We could not load pending work.");
            }
        }
        load();
        return () => controller.abort();
    }, [groupBy, retryKey]);

    return (
        <ShowAll key={groupBy} items={data?.groups ?? []} label="groups">{(visibleGroups, button) => <Panel title="Pending work" count={data ? `${data.totals.awaitingAction} awaiting action` : null} action={button}>
            <div className="pending-work-body">
                <div className="pending-work-toolbar">
                    <p className="muted">
                        Every student's workflow status, grouped by student type, request type or advisor.
                        Statuses are derived from completed actions and cannot be edited here.
                    </p>
                    <FilterSelect label="Group by" value={groupBy} onChange={setGroupBy}>
                        {GROUP_BY_OPTIONS.map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                        ))}
                    </FilterSelect>
                </div>

                {error && (
                    <Alert tone="error" action={<Button onClick={() => setRetryKey((key) => key + 1)}>Try again</Button>}>
                        {error}{data && " Displayed results may be out of date."}
                    </Alert>
                )}
                {!data && !error && <LoadingState label="Loading pending work..." />}

                {data && (
                    <>
                        <p className="pending-work-totals">
                            {data.totals.students} students &middot; {data.totals.awaitingAction} awaiting action
                            &middot; {data.totals.openSwaps} open swap{data.totals.openSwaps === 1 ? "" : "s"}
                            &middot; {data.totals.completedSwaps} completed swap{data.totals.completedSwaps === 1 ? "" : "s"}
                        </p>
                        {data.groups.length === 0 ? (
                            <EmptyState title="No students yet" />
                        ) : (
                            <div className="pending-work-groups">
                                {visibleGroups.map((group) => <GroupDisclosure key={group.key} group={group} />)}
                            </div>
                        )}
                    </>
                )}
            </div>
        </Panel>}</ShowAll>
    );
}
