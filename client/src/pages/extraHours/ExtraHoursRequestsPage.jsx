import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext.jsx";
import axiosClient from "../../api/axiosClient.js";
import { Plus } from "lucide-react";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import ChooseStudentDialog from "../students/ChooseStudentDialog.jsx";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import useListQuery from "../../hooks/useListQuery.js";
import ExtraHoursRequestForm from "./ExtraHoursRequestForm.jsx";
import ExtraHoursRequestDetail from "./ExtraHoursRequestDetail.jsx";
import { EXTRA_HOURS_LABELS, OPTION_LABELS, RequestStatus, SETTLEMENT_STATUS_LABELS, dateTime, displayStatus, money } from "./extraHoursShared.jsx";
import { ExtraHoursPagination } from "./extraHoursListShared.jsx";
import "./ExtraHours.css";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";

export default function ExtraHoursRequestsPage({ createMode = false }) {
    const { requestId } = useParams();
    if (createMode) return <ExtraHoursRequestForm />;
    if (requestId) return <ExtraHoursRequestDetail />;
    return <RequestQueue />;
}
function RequestQueue() {
    const { user } = useAuth();
    const advisor = user.permissionRole === "advisor";
    const [choosing, setChoosing] = useState(false);
    const base = advisor ? "/advisor/extra-hours" : "/coordinator/extra-hours";
    const query = useListQuery({ filterKeys: ["status", "advisor", "decision", "settlementOption", "settlementStatus", "page", "studentId", "term", "student"], pageKey: "page", load: async ({ q, ...params }, signal) => (await axiosClient.get("/extra-hours/requests", { params: { ...params, ...(q && { studentId: q }), ...(!advisor && { sort: "waiting" }) }, signal })).data });
    const list = query.rows;
    // Req 86: every advisor account, so choices don't shrink as the results narrow.
    const [advisors, setAdvisors] = useState([]), [advisorsFailed, setAdvisorsFailed] = useState(false);
    useEffect(() => {
        if (advisor) return undefined;
        const controller = new AbortController();
        axiosClient.get("/advisors", { signal: controller.signal })
            .then(({ data }) => setAdvisors(data.advisors))
            .catch(() => { if (!controller.signal.aborted) setAdvisorsFailed(true); });
        return () => controller.abort();
    }, [advisor]);
    return <section className="extra-hours-page"><WorkspaceHeader workspace="requests" title="Extra-hours requests" actions={advisor && <Button variant="primary" icon={Plus} onClick={() => setChoosing(true)}>New request</Button>} />
        {advisor && choosing && <ChooseStudentDialog
            title="New extra-hours request"
            intro="Extra hours are requested for one advising student and term. A coordinator decides; the student then chooses how to pay."
            continueLabel="Continue to request"
            pathFor={(studentId) => `/advisor/students/${studentId}/extra-hours/new`}
            onClose={() => setChoosing(false)}
        />}
        <ListToolbar query={query} searchLabel="Search by student ID" resultLabel={query.refreshing ? "Updating..." : `${list?.pagination.total || 0} requests`}>
            <FilterSelect label="Status" value={query.filters.status} onChange={(value) => query.setFilter("status", value)}><option value="">All statuses</option>{Object.entries(EXTRA_HOURS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</FilterSelect>
            {/* Advisors can see every advising student's requests; "Me" narrows to the ones they sent. */}
            {advisor && <FilterSelect label="Requested by" value={query.filters.advisor} onChange={(value) => query.setFilter("advisor", value)}><option value="">Any advisor</option><option value={user._id}>Me</option></FilterSelect>}
            {!advisor && <>
                <FilterSelect label="Requesting advisor" value={query.filters.advisor} onChange={(value) => query.setFilter("advisor", value)}><option value="">All advisors</option>{advisors.map((item) => <option key={item._id} value={item._id}>{item.fullName}</option>)}</FilterSelect>
                <FilterSelect label="Coordinator decision" value={query.filters.decision} onChange={(value) => query.setFilter("decision", value)}><option value="">All decisions</option><option value="none">No decision</option><option value="approved">Approved</option><option value="rejected">Rejected</option></FilterSelect>
                <FilterSelect label="Settlement option" value={query.filters.settlementOption} onChange={(value) => query.setFilter("settlementOption", value)}><option value="">All options</option><option value="none">Not selected</option>{Object.entries(OPTION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</FilterSelect>
                <FilterSelect label="Settlement status" value={query.filters.settlementStatus} onChange={(value) => query.setFilter("settlementStatus", value)}><option value="">All settlement statuses</option>{Object.entries(SETTLEMENT_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</FilterSelect>
            </>}
        </ListToolbar>
        {advisorsFailed && <Alert tone="warning">We could not load the advisor choices. Reload the page to filter by advisor.</Alert>}
        {query.error && (list ? <Alert tone="error" action={<Button onClick={query.retry}>Try again</Button>}>{query.error} Results may be out of date.</Alert> : <ErrorState message={query.error} onRetry={query.retry} />)}
        {query.initialLoading ? <LoadingState label="Loading extra-hours requests..." /> : list && <section className="card">
            {list.records.length ? <div className="extra-hours-table-wrap"><table className="table eh-request-table"><thead><tr><th>Student</th><th>Term</th><th>Courses / extra hours</th><th>Charge</th><th>Status</th><th>Settlement option</th><th>Submitted</th><th>Action</th></tr></thead><tbody>{list.records.map((request) => <tr key={request.id}>
                <td><Link to={`${advisor ? "/advisor" : "/staff"}/students/${request.student?.id}`}>{request.student?.fullName}</Link><span className="eh-cell-meta">{request.student?.studentId}</span><span className="eh-cell-meta">Advisor: {request.advisor?.fullName}</span></td><td>{request.academicTerm?.season} {request.academicTerm?.academicYear}</td><td>{request.requestedCourses.map((course) => course.canonicalCode).join(", ")}<span className="eh-cell-meta">+{request.totalExtraHours} hours</span></td><td>{money(request.totalCost)}</td><td><RequestStatus status={displayStatus(request)} /></td><td>{OPTION_LABELS[request.settlementOption] ?? "Not selected"}</td><td>{dateTime(request.createdAt)}</td><td><Link className="btn" to={`${base}/${request.id}${query.search}`}>{request.canDecide ? "Review request" : "View request"}</Link></td>
            </tr>)}</tbody></table></div> : <EmptyState title={query.activeCount ? "No requests match these filters" : "No extra-hours requests yet"} description={advisor ? (query.activeCount ? "Change the filters, or choose New request to start one." : "Choose New request to start one for an advising student.") : "Advisor requests will appear here for your decision."} />}
            <ExtraHoursPagination pagination={list.pagination} query={query} />
        </section>}
    </section>;
}
