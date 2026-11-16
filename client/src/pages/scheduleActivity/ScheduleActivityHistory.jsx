import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import { formatDateTime, formatTerm } from "../students/studentsShared.js";
import "./ScheduleActivity.css";

const PAGE_SIZE = 25;
const ACTION_LABELS = { processed: "Schedule processed", reopened: "Schedule reopened" };

export default function ScheduleActivityHistory({ endpoint, title = "Schedule activity" }) {
    const [searchParams, setSearchParams] = useSearchParams();
    const page = Number(searchParams.get("page") || 1);
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [retryKey, setRetryKey] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setLoading(true);
            setError("");
            try {
                const { data } = await axiosClient.get(endpoint, {
                    params: { page, limit: PAGE_SIZE },
                    signal: controller.signal,
                });
                if (!controller.signal.aborted) setResult(data);
            } catch (failure) {
                if (!controller.signal.aborted) {
                    setError(failure.response?.data?.message || "We could not load schedule activity.");
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        load();
        return () => controller.abort();
    }, [endpoint, page, retryKey]);

    function goToPage(nextPage) {
        const next = new URLSearchParams(searchParams);
        if (nextPage <= 1) next.delete("page");
        else next.set("page", String(nextPage));
        setSearchParams(next, { replace: true });
    }

    const activities = result?.activities ?? [];
    const pagination = result?.pagination;

    return (
        <section className="schedule-activity" aria-label={title} aria-busy={loading}>
            {error && (result
                ? <Alert tone="error" action={<Button onClick={() => setRetryKey((value) => value + 1)}>Try again</Button>}>{error} The displayed history may be out of date.</Alert>
                : <ErrorState message={error} onRetry={() => setRetryKey((value) => value + 1)} />)}
            {!result && loading && <LoadingState label="Loading schedule activity..." />}
            {result && activities.length === 0 && (
                <EmptyState
                    title="No schedule activity recorded"
                    description="Schedule processing and reopening actions will appear here when they are recorded."
                />
            )}
            {activities.length > 0 && (
                <>
                    {loading && <p className="schedule-activity-updating" role="status">Updating history...</p>}
                    <div className="schedule-activity-table-wrap">
                        <table className="table schedule-activity-table">
                            <thead><tr>
                                <th>Student ID</th><th>Academic term</th><th>Action</th><th>Version</th>
                                <th>Staff member</th><th>Date and time</th><th>Reopening reason</th>
                            </tr></thead>
                            <tbody>{activities.map((activity) => (
                                <tr key={activity.id}>
                                    <td>{activity.studentRecordId && activity.studentId
                                        ? <Link to={`/staff/students/${activity.studentRecordId}/activity`}>{activity.studentId}</Link>
                                        : activity.studentId || "Not recorded"}</td>
                                    <td>{formatTerm(activity.academicTerm)}</td>
                                    <td>{ACTION_LABELS[activity.action] || activity.action}</td>
                                    <td>{activity.scheduleVersion}</td>
                                    <td>{activity.actorName}<span>{activity.actorEmail}</span><span>{activity.actorRole}</span></td>
                                    <td>{formatDateTime(activity.occurredAt)}</td>
                                    <td className="schedule-activity-reason">{activity.action === "reopened" ? activity.reason || "Not recorded" : "—"}</td>
                                </tr>
                            ))}</tbody>
                        </table>
                    </div>
                    {pagination?.totalPages > 1 && (
                        <footer className="schedule-activity-pagination">
                            <span>Page {pagination.page} of {pagination.totalPages} · {pagination.total} entries</span>
                            <div>
                                <Button disabled={loading || pagination.page <= 1} onClick={() => goToPage(pagination.page - 1)}>Previous</Button>
                                <Button disabled={loading || pagination.page >= pagination.totalPages} onClick={() => goToPage(pagination.page + 1)}>Next</Button>
                            </div>
                        </footer>
                    )}
                </>
            )}
        </section>
    );
}
