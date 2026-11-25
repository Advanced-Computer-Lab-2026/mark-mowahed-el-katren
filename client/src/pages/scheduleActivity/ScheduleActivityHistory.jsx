import { useState } from "react";
import { Link } from "react-router-dom";
import { Download, History } from "lucide-react";
import { showFeedback } from "../../api/actionFeedback.js";
import axiosClient from "../../api/axiosClient.js";
import ListToolbar, { FilterDate, FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import { getRoleLabel } from "../../components/navigation.js";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import { formatDateTime, formatTerm } from "../students/studentsShared.js";
import { ACTION_LABELS, downloadScheduleActivityCsv } from "./scheduleActivityExport.js";
import "./ScheduleActivity.css";

const PAGE_SIZE = 25;
// The readers cap limit at 100, so an export of everything currently filtered walks the pages.
const EXPORT_PAGE_SIZE = 100;
const ACTION_BADGES = { processed: "badge-success", reopened: "badge-warning" };

const PAGE_KEYS = { q: "q", action: "action", occurredFrom: "occurredFrom", occurredTo: "occurredTo", page: "page" };
// A student's record keeps the student list's filters in the address. They must never filter
// this student's history, so the record uses its own names.
const RECORD_KEYS = { q: "activityQ", action: "activityAction", occurredFrom: "activityFrom", occurredTo: "activityTo", page: "activityPage" };

/** Every recorded processing and reopening, or one student's when `student` is given. */
export default function ScheduleActivityHistory({ endpoint, student = null }) {
    const keys = student ? RECORD_KEYS : PAGE_KEYS;
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState("");

    function apiParams(params) {
        return Object.fromEntries(Object.entries(keys).filter(([name, key]) => name !== "page" && params[key]).map(([name, key]) => [name, params[key]]));
    }

    const query = useListQuery({
        searchKey: keys.q,
        filterKeys: [keys.action, keys.occurredFrom, keys.occurredTo, keys.page],
        pageKey: keys.page,
        load: async (params, signal) => (await axiosClient.get(endpoint, { params: { ...apiParams(params), page: params[keys.page] || 1, limit: PAGE_SIZE }, signal })).data,
    });

    const { filters, rows: result } = query;
    const setter = (name) => (value) => query.setFilter(keys[name], value);
    const activities = result?.activities ?? [];
    const pagination = result?.pagination;
    const total = pagination?.total ?? 0;
    const filtered = query.activeCount > 0;
    const resultLabel = query.initialLoading ? "Loading..." : query.refreshing ? "Updating..." : result ? `${total} ${total === 1 ? "entry" : "entries"}${filtered ? " match" : ""}` : "";

    async function exportHistory() {
        setExporting(true);
        setExportError("");
        try {
            const params = apiParams(Object.fromEntries(new URLSearchParams(query.search)));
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
                showFeedback({ tone: "info", title: "Nothing to export" });
                return;
            }
            downloadScheduleActivityCsv(rows, `schedule-activity-${new Date().toISOString().slice(0, 10)}.csv`);
        } catch (failure) {
            const message = failure.response?.data?.message || "We could not export the schedule activity history.";
            setExportError(message);
            showFeedback({ tone: "error", title: "Download failed", detail: message });
        } finally {
            setExporting(false);
        }
    }

    return (
        <>
            <ListToolbar
                query={query}
                searchLabel={student ? "Search by staff name or GUC email" : "Search by student ID, or a staff member's name or GUC email"}
                resultLabel={resultLabel}
                actions={<Button icon={Download} loading={exporting} disabled={activities.length === 0} onClick={exportHistory}>Export CSV</Button>}
            >
                <FilterSelect label="Action" value={filters[keys.action]} onChange={setter("action")}>
                    <option value="">All actions</option>
                    {Object.entries(ACTION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </FilterSelect>
                <FilterDate label="From" value={filters[keys.occurredFrom]} max={filters[keys.occurredTo]} onChange={setter("occurredFrom")} />
                <FilterDate label="To" value={filters[keys.occurredTo]} min={filters[keys.occurredFrom]} onChange={setter("occurredTo")} />
            </ListToolbar>

            {exportError && <Alert tone="error" onDismiss={() => setExportError("")}>{exportError}</Alert>}
            {query.error && result && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>
                    {query.error} The history below may be out of date.
                </Alert>
            )}

            {query.initialLoading ? (
                <LoadingState label="Loading schedule activity..." />
            ) : !result ? (
                <ErrorState message={query.error} onRetry={query.retry} />
            ) : activities.length === 0 ? (
                <div className="card">
                    {filtered
                        ? <EmptyState icon={History} title="No activity matches these filters" description="Clear a filter or change your search." action={<Button onClick={query.clear}>Clear all</Button>} />
                        : <EmptyState icon={History} title="No schedule activity yet" description="An entry appears here each time an advising schedule is processed or reopened." />}
                </div>
            ) : (
                <div className={`card ${query.refreshing ? "schedule-activity-refreshing" : ""}`} aria-busy={query.refreshing}>
                    <div className="schedule-activity-table-wrap">
                        <table className="table schedule-activity-table">
                            <thead>
                                <tr>
                                    <th scope="col">Date and time</th>
                                    <th scope="col">Action</th>
                                    {!student && <th scope="col">Student ID</th>}
                                    <th scope="col">Academic term</th>
                                    <th scope="col">Staff member</th>
                                    <th scope="col">Reopening reason</th>
                                </tr>
                            </thead>
                            <tbody>
                                {activities.map((activity) => (
                                    <tr key={activity.id}>
                                        <td className="schedule-activity-nowrap">{formatDateTime(activity.occurredAt)}</td>
                                        <td>
                                            <span className={`badge ${ACTION_BADGES[activity.action] ?? ""}`}>{ACTION_LABELS[activity.action] || activity.action}</span>
                                            <small>Version {activity.scheduleVersion}</small>
                                        </td>
                                        {!student && (
                                            <td className="schedule-activity-nowrap">
                                                {activity.studentRecordId && activity.studentId
                                                    ? <Link to={`/staff/students/${activity.studentRecordId}/activity`}>{activity.studentId}</Link>
                                                    : activity.studentId || "Not recorded"}
                                            </td>
                                        )}
                                        <td>{formatTerm(activity.academicTerm)}</td>
                                        <td className="schedule-activity-staff">
                                            {activity.actorName}
                                            <small>{getRoleLabel(activity.actorRole)}</small>
                                            <small>{activity.actorEmail}</small>
                                        </td>
                                        <td className="schedule-activity-reason">
                                            {activity.action === "reopened" ? activity.reason || "Not recorded" : <span className="muted">—</span>}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {pagination?.totalPages > 1 && (
                        <footer className="schedule-activity-pagination">
                            <span>Page {pagination.page} of {pagination.totalPages}</span>
                            <div>
                                <Button disabled={query.refreshing || pagination.page <= 1} onClick={() => setter("page")(String(pagination.page - 1))}>Previous</Button>
                                <Button disabled={query.refreshing || pagination.page >= pagination.totalPages} onClick={() => setter("page")(String(pagination.page + 1))}>Next</Button>
                            </div>
                        </footer>
                    )}
                </div>
            )}
        </>
    );
}
