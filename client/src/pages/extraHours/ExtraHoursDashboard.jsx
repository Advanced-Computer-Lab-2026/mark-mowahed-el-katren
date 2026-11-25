import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext.jsx";
import axiosClient from "../../api/axiosClient.js";
import { Panel, PanelContent, SHOWN, ViewAllButton, ViewAllLink, WorkList } from "../../components/patterns/Dashboard.jsx";
import { EmptyState } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { RequestStatus, dateTime, displayStatus } from "./extraHoursShared.jsx";

// The most the API returns at once.
const MOST = 100;

/**
 * Extra-hours requests on the staff dashboards; authorization stays in the API. Advisors and
 * administrators see pending requests first. A coordinator's pending requests are in their
 * decision queue, so here they see the latest updates instead.
 */
export default function ExtraHoursDashboard({ coordinator = false, id }) {
    const administrator = useAuth().user.permissionRole === "administrator";
    // Only coordinators have a page of every request, so for the others the list opens in place.
    const [open, setOpen] = useState(false);
    const requests = useLoad(async (signal) => {
        const [latest, pending] = await Promise.all([
            axiosClient.get("/extra-hours/requests", { params: { limit: open ? MOST : SHOWN, sort: coordinator ? "updated" : "waiting" }, signal }),
            axiosClient.get("/extra-hours/requests", { params: { limit: 1, status: "pending" }, signal }),
        ]);
        return { records: latest.data.records, total: latest.data.pagination.total, pending: pending.data.pagination.total };
    }, { key: String(open), fallback: "We could not load extra-hours updates." });

    const total = requests.data?.total ?? 0;
    const records = requests.data?.records ?? [];

    function linkTo(request) {
        if (coordinator) return `/coordinator/extra-hours/${request.id}`;
        return `${administrator ? "/staff" : "/advisor"}/students/${request.student?.id}/extra-hours/${request.id}`;
    }

    return (
        <Panel
            id={id}
            title="Extra hours"
            count={requests.data ? `${requests.data.pending} pending` : null}
            action={coordinator
                ? <ViewAllLink count={total} label="extra-hours requests" to="/coordinator/extra-hours" />
                : total > SHOWN && <ViewAllButton count={total} label="extra-hours requests" open={open} onToggle={() => setOpen((current) => !current)} />}
            footer={coordinator ? <>
                <Link to="/staff/extra-hours-financials">Financial records</Link>
            </> : <Link to={administrator ? "/staff/students" : "/advisor/students?advisor=me"}>{administrator ? "Open students" : "Open assigned students"}</Link>}
        >
            <PanelContent state={requests} loadingLabel="Loading extra-hours updates...">
                {() => records.length === 0 ? (
                    <EmptyState icon={ClipboardList} title="No extra-hours requests yet" description={coordinator || administrator ? "Advisor requests will appear here." : "Create a request from an assigned student's Extra hours tab."} />
                ) : <>
                    {open && total > MOST && records.length === MOST && <p className="dashboard-panel-description">Showing {MOST} of {total}.</p>}
                    <WorkList items={(open ? records : records.slice(0, SHOWN)).map((request) => ({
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
