import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download, Search } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import { formatDateTime, formatTerm } from "../students/studentsShared.js";
import { ACTION_LABELS, downloadScheduleActivityCsv } from "./scheduleActivityExport.js";
import "./ScheduleActivity.css";

const PAGE_SIZE = 25;
// The readers cap limit at 100, so an export of everything currently filtered walks the pages.
const EXPORT_PAGE_SIZE = 100;

function activityParams({ action, occurredFrom, occurredTo, q }) {
    const params = {};
    if (action) params.action = action;
    if (occurredFrom) params.occurredFrom = occurredFrom;
    if (occurredTo) params.occurredTo = occurredTo;
    if (q) params.q = q;
    return params;
}

export default function ScheduleActivityHistory({ endpoint, title = "Schedule activity" }) {
    const [searchParams, setSearchParams] = useSearchParams();
    const page = Number(searchParams.get("page") || 1);
    const action = searchParams.get("action") || "";
    const occurredFrom = searchParams.get("occurredFrom") || "";
    const occurredTo = searchParams.get("occurredTo") || "";
    const q = searchParams.get("q") || "";
    const [searchText, setSearchText] = useState(q);
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState("");
    const [retryKey, setRetryKey] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setLoading(true);
            setError("");
            try {
                const { data } = await axiosClient.get(endpoint, {
                    params: { ...activityParams({ action, occurredFrom, occurredTo, q }), page, limit: PAGE_SIZE },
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
    }, [endpoint, page, action, occurredFrom, occurredTo, q, retryKey]);

    function goToPage(nextPage) {
        const next = new URLSearchParams(searchParams);
        if (nextPage <= 1) next.delete("page");
        else next.set("page", String(nextPage));
        setSearchParams(next, { replace: true });
    }

    /** Filters apply from the first page: page 3 of the old result rarely exists in the new one. */
    function setFilter(name, value) {
        const next = new URLSearchParams(searchParams);
        if (value) next.set(name, value);
        else next.delete(name);
        next.delete("page");
        setSearchParams(next, { replace: true });
    }

    function clearFilters() {
        const next = new URLSearchParams(searchParams);
        for (const name of ["action", "occurredFrom", "occurredTo", "q", "page"]) next.delete(name);
        setSearchText("");
        setSearchParams(next, { replace: true });
    }

    async function exportHistory() {
        setExporting(true);
        setExportError("");
        try {
            const params = activityParams({ action, occurredFrom, occurredTo, q });
            const rows = [];
            let current = 1;
            let totalPages = 1;
            do {
                const { data } = await axiosClient.get(endpoint, {
                    params: { ...params, page: current, limit: EXPORT_PAGE_SIZE },
                });
                rows.push(...(data.activities ?? []));
                totalPages = data.pagination?.totalPages ?? 1;
                current += 1;
            } while (current <= totalPages);

            if (rows.length === 0) {
                setExportError("There is nothing to export for the current filters.");
                return;
            }
            downloadScheduleActivityCsv(rows, `schedule-activity-${new Date().toISOString().slice(0, 10)}.csv`);
        } catch (failure) {
            setExportError(failure.response?.data?.message || "We could not export the schedule activity history.");
        } finally {
            setExporting(false);
        }
    }

    const activities = result?.activities ?? [];
    const pagination = result?.pagination;
    const filtered = Boolean(action || occurredFrom || occurredTo || q);

    return (
        <section className="schedule-activity" aria-label={title} aria-busy={loading}>
            <form className="schedule-activity-search" onSubmit={(event) => { event.preventDefault(); setFilter("q", searchText.trim()); }}>
                <label htmlFor="schedule-activity-q">Search by student ID, or a staff member&apos;s name or GUC email</label>
                <div>
                    <input
                        id="schedule-activity-q"
                        name="q"
                        type="search"
                        value={searchText}
                        maxLength={100}
                        placeholder="Search schedule activity"
                        onChange={(event) => {
                            setSearchText(event.target.value);
                            if (event.target.value === "") setFilter("q", "");
                        }}
                    />
                    <Button type="submit" variant="primary" icon={Search}>Search</Button>
                </div>
            </form>

            <div className="schedule-activity-filters">
                <label className="schedule-activity-field" htmlFor="schedule-activity-action">
                    Action type
                    <select
                        id="schedule-activity-action"
                        value={action}
                        onChange={(event) => setFilter("action", event.target.value)}
                    >
                        <option value="">All actions</option>
                        <option value="processed">{ACTION_LABELS.processed}</option>
                        <option value="reopened">{ACTION_LABELS.reopened}</option>
                    </select>
                </label>
                <label className="schedule-activity-field" htmlFor="schedule-activity-from">
                    From date
                    <input
                        id="schedule-activity-from"
                        type="date"
                        value={occurredFrom}
                        max={occurredTo || undefined}
                        onChange={(event) => setFilter("occurredFrom", event.target.value)}
                    />
                </label>
                <label className="schedule-activity-field" htmlFor="schedule-activity-to">
                    To date
                    <input
                        id="schedule-activity-to"
                        type="date"
                        value={occurredTo}
                        min={occurredFrom || undefined}
                        onChange={(event) => setFilter("occurredTo", event.target.value)}
                    />
                </label>
                <div className="schedule-activity-filter-actions">
                    {filtered && <Button onClick={clearFilters}>Clear filters</Button>}
                    <Button
                        icon={Download}
                        loading={exporting}
                        disabled={loading || activities.length === 0}
                        onClick={exportHistory}
                    >
                        Export CSV
                    </Button>
                </div>
            </div>

            {exportError && <Alert tone="error" onDismiss={() => setExportError("")}>{exportError}</Alert>}
            {error && (result
                ? <Alert tone="error" action={<Button onClick={() => setRetryKey((value) => value + 1)}>Try again</Button>}>{error} The displayed history may be out of date.</Alert>
                : <ErrorState message={error} onRetry={() => setRetryKey((value) => value + 1)} />)}
            {!result && loading && <LoadingState label="Loading schedule activity..." />}
            {result && activities.length === 0 && (
                <EmptyState
                    title={filtered ? "No schedule activity matched" : "No schedule activity recorded"}
                    description={filtered
                        ? "No entries match the current search and filters. Clear them to see the whole history."
                        : "Schedule processing and reopening actions will appear here when they are recorded."}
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
