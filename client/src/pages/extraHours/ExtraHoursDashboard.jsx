import { ClipboardList } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext.jsx";
import axiosClient from "../../api/axiosClient.js";
import { Panel, PanelContent, WorkList } from "../../components/patterns/Dashboard.jsx";
import { EmptyState } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { RequestStatus, dateTime, displayStatus } from "./extraHoursShared.jsx";

const SHOWN = 5;

/**
 * Extra-hours requests on the staff dashboards; authorization stays in the API. Advisors and
 * administrators see pending requests first. A coordinator's pending requests are in their
 * decision queue, so here they see the latest updates instead.
 */
export default function ExtraHoursDashboard({ coordinator = false, id }) {
    const administrator = useAuth().user.permissionRole === "administrator";
    const requests = useLoad(async (signal) => {
        const [latest, pending] = await Promise.all([
            axiosClient.get("/extra-hours/requests", { params: { limit: SHOWN, sort: coordinator ? "updated" : "waiting" }, signal }),
            axiosClient.get("/extra-hours/requests", { params: { limit: 1, status: "pending" }, signal }),
        ]);
        return { records: latest.data.records, total: latest.data.pagination.total, pending: pending.data.pagination.total };
    }, { fallback: "We could not load extra-hours updates." });

    function linkTo(request) {
        if (coordinator) return `/coordinator/extra-hours/${request.id}`;
        return `${administrator ? "/staff" : "/advisor"}/students/${request.student?.id}/extra-hours/${request.id}`;
    }

    return (
        <Panel
            id={id}
            title="Extra hours"
            count={requests.data ? `${requests.data.pending} pending` : null}
            footer={coordinator ? <>
                <Link to="/coordinator/extra-hours">All requests</Link>
                <Link to="/staff/extra-hours-financials">Financial records</Link>
            </> : <Link to={administrator ? "/staff/students" : "/advisor/students?advisor=me"}>{administrator ? "Open students" : "Open assigned students"}</Link>}
        >
            <PanelContent state={requests} loadingLabel="Loading extra-hours updates...">
                {({ records, total }) => records.length === 0 ? (
                    <EmptyState icon={ClipboardList} title="No extra-hours requests yet" description={coordinator || administrator ? "Advisor requests will appear here." : "Create a request from an assigned student's Extra hours tab."} />
                ) : <>
                    {total > records.length && <p className="dashboard-panel-description">{coordinator ? "Latest updates" : "Pending first"}, showing {records.length} of {total}.</p>}
                    <WorkList items={records.map((request) => ({
                        key: request.id,
                        title: request.student?.fullName ?? "Student unavailable",
                        meta: `${request.requestedCourses.map((course) => course.canonicalCode).join(", ")} · Updated ${dateTime(request.updatedAt)}`,
                        badge: <RequestStatus status={displayStatus(request)} />,
                        to: linkTo(request),
                    }))} />
                </>}
            </PanelContent>
        </Panel>
    );
}
