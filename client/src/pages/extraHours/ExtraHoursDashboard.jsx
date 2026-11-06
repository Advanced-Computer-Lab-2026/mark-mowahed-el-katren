import { useEffect, useState } from "react";
import { ChevronRight, ClipboardList } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext.jsx";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, EmptyState, LoadingState } from "../../components/ui";
import { RequestStatus, dateTime } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

// Domain component shared by the two staff dashboards; authorization stays in the API.
export default function ExtraHoursDashboard({ coordinator = false }) {
    const administrator = useAuth().user.permissionRole === "administrator";
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [retryKey, setRetryKey] = useState(0);
    // Loads when the dashboard opens, like its other counts; there is no refresh button (final-report.md).
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        async function load() {
            try {
                const [latest, pending, changes] = await Promise.all([
                    axiosClient.get("/extra-hours/requests", { params: { limit: 5, sort: "updated", ...(coordinator && { status: "pending" }) }, signal }),
                    axiosClient.get("/extra-hours/requests", { params: { limit: 1, status: "pending" }, signal }),
                    coordinator ? axiosClient.get("/extra-hours/requests", { params: { limit: 5, sort: "updated" }, signal }) : Promise.resolve(null),
                ]);
                if (!signal.aborted) { setData({ records: latest.data.records, pending: pending.data.pagination.total, changes: changes?.data.records || [] }); setError(""); }
            } catch (failure) {
                if (!signal.aborted) setError(failure.response?.data?.message || "We could not load extra-hours updates.");
            }
        }
        load();
        return () => controller.abort();
    }, [coordinator, retryKey]);
    return <details className="extra-hours-disclosure">
        <summary className="extra-hours-work-row">
            <ClipboardList size={18} aria-hidden="true" />
            <span className="extra-hours-work-label">{coordinator ? "Extra hours waiting for your decision" : "Extra-hours updates"}</span>
            <strong className={data?.pending > 0 ? "has-work" : ""}>{error ? "Update failed" : data ? `${data.pending} pending` : "Loading..."}</strong>
            <ChevronRight className="extra-hours-work-chevron" size={16} aria-hidden="true" />
        </summary>
        <div className="extra-hours-page extra-hours-dashboard" aria-label="Extra-hours updates">
        <div className="eh-request-summary"><div>
            <p className="muted">{coordinator ? "Review the quote and reason before deciding. Showing up to five waiting requests." : administrator ? "Recent extra-hours updates across students. Pending decisions belong to the coordinator." : "Latest changes for your assigned students. Pending requests are waiting for the coordinator."}</p></div>
            </div>
        {error && <Alert tone="error" action={<Button onClick={() => setRetryKey((key) => key + 1)}>Try again</Button>}>{error}{data && " Displayed results may be out of date."}</Alert>}
        {!data && !error && <LoadingState label="Loading extra-hours updates..." />}
        {data && (data.records.length ? <div className="extra-hours-table-wrap"><table className="table"><thead><tr><th>Student</th><th>Courses</th><th>Status</th><th>Updated</th><th>Action</th></tr></thead><tbody>
            {data.records.map((request) => <tr key={request.id}><td>{request.student.fullName}<span className="eh-cell-meta">{request.student.studentId}</span></td><td>{request.requestedCourses.map((course) => course.canonicalCode).join(", ")}</td><td><RequestStatus status={request.status} /></td><td>{dateTime(request.updatedAt)}</td><td><Link className="btn" to={coordinator ? `/coordinator/extra-hours/${request.id}` : `${administrator ? "/staff" : "/advisor"}/students/${request.student.id}/extra-hours/${request.id}`}>{coordinator ? "Review request" : "View request"}</Link></td></tr>)}
        </tbody></table></div> : <EmptyState title={coordinator ? "No extra-hours decisions waiting" : "No extra-hours requests yet"} description={coordinator ? "New advisor requests will appear here." : administrator ? "Advisor requests will appear here." : "Create a request from an assigned student's Extra hours tab."} />)}
        {coordinator && data?.changes.length > 0 && <details><summary>Recent request and settlement updates</summary><ul>{data.changes.map((request) => <li key={request.id}><Link to={`/coordinator/extra-hours/${request.id}`}>{request.student.fullName}</Link>{" "}<RequestStatus status={request.status} />{" "}<span className="muted">{dateTime(request.updatedAt)}</span></li>)}</ul></details>}
        <div className="extra-hours-actions">{coordinator ? <><Link to="/coordinator/extra-hours?status=pending">View all pending requests</Link><Link to="/coordinator/extra-hours">Request history</Link><Link to="/staff/extra-hours-financials">Open financial records</Link></> : <Link to={administrator ? "/staff/students" : "/advisor/students?advisor=me"}>{administrator ? "Open students" : "Open assigned students"}</Link>}</div>
        </div>
    </details>;
}
