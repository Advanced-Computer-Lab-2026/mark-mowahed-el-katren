import { Link, useOutletContext, useParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext.jsx";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import useListQuery from "../../hooks/useListQuery.js";
import ExtraHoursRequestForm from "../extraHours/ExtraHoursRequestForm.jsx";
import ExtraHoursRequestDetail from "../extraHours/ExtraHoursRequestDetail.jsx";
import { EXTRA_HOURS_LABELS, RequestStatus, dateTime, displayStatus, money } from "../extraHours/extraHoursShared.jsx";
import { ExtraHoursPagination } from "../extraHours/extraHoursListShared.jsx";
import "../extraHours/ExtraHours.css";

export default function StudentExtraHoursSection({ createMode = false }) {
    const workspace = useOutletContext();
    const { requestId } = useParams();
    if (workspace.student.studentType !== "advising") return <EmptyState title="Extra hours apply to advising students" description="Use Overview to return to this student's record." />;
    if (createMode) return <ExtraHoursRequestForm key={workspace.student._id} workspace={workspace} />;
    if (requestId) return <ExtraHoursRequestDetail key={`${workspace.student._id}:${requestId}`} workspace={workspace} />;
    return <StudentRequests key={workspace.student._id} workspace={workspace} />;
}

function StudentRequests({ workspace }) {
    const { student, root, search } = workspace;
    const { user } = useAuth();
    const advisor = user.permissionRole === "advisor";
    // Student-list filters remain in the URL, but must never filter this student's requests.
    const query = useListQuery({
        filterKeys: ["ehStatus", "ehPage"], pageKey: "ehPage",
        load: async ({ ehStatus, ehPage }, signal) => (await axiosClient.get("/extra-hours/requests", {
            params: { student: student._id, status: ehStatus, page: ehPage }, signal,
        })).data,
    });
    const list = query.rows;
    return <section className="extra-hours-page">
        <header className="ui-page-header"><div className="ui-page-header-row">
            <h2>Extra hours</h2>{advisor ? <Link className="btn btn-primary" to={`${root}/extra-hours/new${search}`}>New request</Link> : <Link className="btn" to={`/staff/extra-hours-financials?q=${encodeURIComponent(student.studentId)}`}>Student financial records</Link>}
        </div><p>Review requests, decisions and settlement status for this student.</p></header>
        <div className="extra-hours-actions">
            <FilterSelect label="Request status" value={query.filters.ehStatus} onChange={(value) => query.setFilter("ehStatus", value)}>
                <option value="">All statuses</option>{Object.entries(EXTRA_HOURS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </FilterSelect>
            {query.filters.ehStatus && <Button onClick={() => query.setFilter("ehStatus", "")}>Clear status</Button>}
            <span role="status">{query.refreshing ? "Updating..." : `${list?.pagination.total || 0} requests`}</span>
        </div>
        {query.error && (list ? <Alert tone="error" action={<Button onClick={query.retry}>Try again</Button>}>{query.error} Results may be out of date.</Alert> : <ErrorState message={query.error} onRetry={query.retry} />)}
        {query.initialLoading ? <LoadingState label="Loading this student's requests..." /> : list && <section className="card">
            {list.records.length ? <div className="extra-hours-table-wrap"><table className="table"><thead><tr><th>Term</th><th>Courses</th><th>Extra hours</th><th>Charge</th><th>Status</th><th>Submitted</th><th>Action</th></tr></thead>
                <tbody>{list.records.map((request) => <tr key={request.id}>
                    <td>{request.academicTerm?.season} {request.academicTerm?.academicYear}</td><td>{request.requestedCourses.map((course) => course.canonicalCode).join(", ")}</td><td>{request.totalExtraHours}</td><td>{money(request.totalCost)}</td><td><RequestStatus status={displayStatus(request)} /></td><td>{dateTime(request.createdAt)}</td><td><Link className="btn" to={`${root}/extra-hours/${request.id}${search}`}>{request.canDecide ? "Review request" : "View request"}</Link></td>
                </tr>)}</tbody></table></div> : <EmptyState title={query.filters.ehStatus ? "No requests match this status" : "No extra-hours requests for this student"} description={advisor ? "Use New request to check eligible courses and the available academic terms." : "Requests submitted by this student's advisor will appear here."} />}
            <ExtraHoursPagination pagination={list.pagination} query={{ ...query, setFilter: (_, value) => query.setFilter("ehPage", value) }} />
        </section>}
    </section>;
}
