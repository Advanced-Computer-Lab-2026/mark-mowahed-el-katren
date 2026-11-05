import { Link, useParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext.jsx";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, EmptyState, ErrorState, LoadingState, PageHeader } from "../../components/ui";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import useListQuery from "../../hooks/useListQuery.js";
import ExtraHoursRequestForm from "./ExtraHoursRequestForm.jsx";
import ExtraHoursRequestDetail from "./ExtraHoursRequestDetail.jsx";
import { EXTRA_HOURS_LABELS, RequestStatus, dateTime, money } from "./extraHoursShared.jsx";
import { ExtraHoursPagination } from "./extraHoursListShared.jsx";
import "./ExtraHours.css";

export default function ExtraHoursRequestsPage({ createMode = false }) {
    const { requestId } = useParams();
    if (createMode) return <ExtraHoursRequestForm />;
    if (requestId) return <ExtraHoursRequestDetail />;
    return <RequestQueue />;
}
function RequestQueue() {
    const { user } = useAuth();
    const advisor = user.permissionRole === "advisor";
    const base = advisor ? "/advisor/extra-hours" : "/coordinator/extra-hours";
    const query = useListQuery({ filterKeys: ["status", "page", "studentId", "term", "student"], pageKey: "page", load: async ({ q, ...params }, signal) => (await axiosClient.get("/extra-hours/requests", { params: { ...params, ...(q && { studentId: q }), ...(!advisor && { sort: "waiting" }) }, signal })).data });
    const list = query.rows;
    return <section className="extra-hours-page"><PageHeader title="Extra-hours requests" back={!advisor ? { to: "/coordinator", label: "Back to dashboard" } : undefined} actions={advisor && <Link className="btn btn-primary" to={`${base}/new`} state={{ fromSearch: query.search }}>New request</Link>} />
        <ListToolbar query={query} searchLabel="Search by student ID" resultLabel={query.refreshing ? "Updating..." : `${list?.pagination.total || 0} requests`}>
            <FilterSelect label="Status" value={query.filters.status} onChange={(value) => query.setFilter("status", value)}><option value="">All statuses</option>{Object.entries(EXTRA_HOURS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</FilterSelect>
        </ListToolbar>
        {query.error && (list ? <Alert tone="error" action={<Button onClick={query.retry}>Try again</Button>}>{query.error} Results may be out of date.</Alert> : <ErrorState message={query.error} onRetry={query.retry} />)}
        {query.initialLoading ? <LoadingState label="Loading extra-hours requests..." /> : list && <section className="card">
            {list.records.length ? <div className="extra-hours-table-wrap"><table className="table eh-request-table"><thead><tr><th>Student</th><th>Term</th><th>Courses / extra hours</th><th>Charge</th><th>Status</th><th>Submitted</th><th>Action</th></tr></thead><tbody>{list.records.map((request) => <tr key={request.id}>
                <td><Link to={`${advisor ? "/advisor" : "/staff"}/students/${request.student?.id}`}>{request.student?.fullName}</Link><span className="eh-cell-meta">{request.student?.studentId}</span></td><td>{request.academicTerm?.season} {request.academicTerm?.academicYear}</td><td>{request.requestedCourses.map((course) => course.canonicalCode).join(", ")}<span className="eh-cell-meta">+{request.totalExtraHours} hours</span></td><td>{money(request.totalCost)}</td><td><RequestStatus status={request.status} /></td><td>{dateTime(request.createdAt)}</td><td><Link className="btn" to={`${base}/${request.id}${query.search}`}>{request.canDecide ? "Review request" : "View request"}</Link></td>
            </tr>)}</tbody></table></div> : <EmptyState title={query.activeCount ? "No requests match these filters" : "No extra-hours requests yet"} description={advisor ? "Start a request from a student's Extra hours tab." : "Advisor requests will appear here for your decision."} />}
            <ExtraHoursPagination pagination={list.pagination} query={query} />
        </section>}
    </section>;
}
