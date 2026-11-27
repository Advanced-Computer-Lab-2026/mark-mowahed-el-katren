import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { ShowAll } from "../../components/patterns/Dashboard.jsx";
import MetricStrip from "../../components/patterns/MetricStrip.jsx";
import { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import { Alert, Button, EmptyState, LoadingState } from "../../components/ui";
import { formatDateTime, workflowBadgeClass, workflowLabel } from "../students/studentsShared.js";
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
                        <span className={workflowBadgeClass(student.workflowStatus)}>{workflowLabel(student.workflowStatus)}</span>
                        <span className="pending-work-blocking">{student.blockingStep}</span>
                        <span className="pending-work-updated">{formatDateTime(student.lastUpdatedAt)}</span>
                    </li>
                ))}
            </ul>
            </>}</ShowAll>
            {link && (
                <div className="pending-work-group-actions">
                    <Link to={link}>Open {group.label.toLowerCase()} in the student list</Link>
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
        <div className="card pending-work">
            <div className="pending-work-toolbar">
                <FilterSelect label="Group by" value={groupBy} onChange={setGroupBy}>
                    {GROUP_BY_OPTIONS.map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                    ))}
                </FilterSelect>
            </div>

            <div className="pending-work-metrics">
                <MetricStrip plain label="Student progress totals" items={[
                    { key: "students", label: "Students", value: data?.totals.students, to: "/staff/students" },
                    { key: "awaiting", label: "Awaiting action", value: data?.totals.awaitingAction, tone: data?.totals.awaitingAction > 0 ? "warning" : undefined },
                    { key: "open", label: "Open swaps", value: data?.totals.openSwaps },
                    { key: "completed", label: "Completed swaps", value: data?.totals.completedSwaps },
                ]} />
            </div>

            {error && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={() => setRetryKey((key) => key + 1)}>Try again</Button>}>
                    {error}{data && " Displayed results may be out of date."}
                </Alert>
            )}
            {!data && !error && <LoadingState label="Loading student progress..." />}

            {data && (data.groups.length === 0
                ? <EmptyState title="No students yet" />
                : <div className="pending-work-groups">
                    {data.groups.map((group) => <GroupDisclosure key={group.key} group={group} />)}
                </div>)}
        </div>
    );
}
