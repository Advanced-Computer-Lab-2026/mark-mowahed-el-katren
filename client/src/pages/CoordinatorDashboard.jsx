import { Link } from "react-router-dom";
import { CheckCircle2, UserCog } from "lucide-react";
import ExtraHoursDashboard from "./extraHours/ExtraHoursDashboard.jsx";
import PendingWorkSection from "./coordinatorDashboard/PendingWorkSection.jsx";
import axiosClient from "../api/axiosClient.js";
import { BarList, DashboardColumns, Panel, PanelContent, ShowAll, StatStrip, WorkList } from "../components/patterns/Dashboard.jsx";
import { Alert, Button, EmptyState, PageHeader } from "../components/ui";
import useLoad from "../hooks/useLoad.js";
import { ScheduleActivityPanel, termSummary, useCurrentTerms } from "./dashboards/dashboardShared.jsx";
import { WORKFLOW_STATUSES, formatDateTime } from "./students/studentsShared.js";

// Everything a coordinator decides. `all` is the list that holds the rest.
const DECISIONS = [
    {
        label: "Extra hours",
        all: "/coordinator/extra-hours?status=pending",
        async load(signal) {
            const { data } = await axiosClient.get("/extra-hours/requests", { params: { status: "pending", limit: 50 }, signal });
            return {
                total: data.pagination.total,
                rows: data.records.map((request) => ({ id: request.id, student: request.student?.fullName, detail: request.requestedCourses.map((course) => course.canonicalCode).join(", "), since: request.createdAt, to: `/coordinator/extra-hours/${request.id}` })),
            };
        },
    },
    {
        label: "Slot change",
        all: "/staff/slot-changes",
        async load(signal) {
            const { data } = await axiosClient.get("/overrides/list", { params: { status: "pending" }, signal });
            return {
                total: data.overrides.length,
                rows: data.overrides.map((request) => ({ id: request._id, student: request.student?.fullName, detail: request.course?.canonicalCode, since: request.createdAt, to: `/staff/slot-changes/${request._id}` })),
            };
        },
    },
    {
        label: "Graduation plan",
        all: "/coordinator/graduation-plans?status=submitted",
        async load(signal) {
            const { data } = await axiosClient.get("/graduation-plans", { params: { status: "submitted" }, signal });
            return {
                total: data.plans.length,
                rows: data.plans.map((plan) => ({ id: plan._id, student: plan.student?.fullName, detail: `From ${plan.advisor?.fullName ?? "an advisor"}`, since: plan.submittedAt, to: `/coordinator/graduation-plans/${plan._id}` })),
            };
        },
    },
    {
        label: "Exit exam",
        all: "/coordinator/graduation-plans/exit-exams?status=pending",
        async load(signal) {
            const { data } = await axiosClient.get("/exit-exam-requests", { params: { status: "pending" }, signal });
            return {
                total: data.requests.length,
                rows: data.requests.map((request) => ({ id: request._id, student: request.student?.fullName, detail: request.courseCode, since: request.submittedAt, to: `/coordinator/graduation-plans/exit-exams/${request._id}` })),
            };
        },
    },
];

// One source failing must not hide the others, so each is settled on its own.
async function loadDecisions(signal) {
    const results = await Promise.allSettled(DECISIONS.map((source) => source.load(signal)));
    if (results.every((result) => result.status === "rejected")) throw results[0].reason;
    const sources = DECISIONS.map((source, index) => ({ ...source, total: results[index].value?.total ?? null }));
    const rows = results
        .flatMap((result, index) => (result.value?.rows ?? []).map((row) => ({ ...row, type: DECISIONS[index].label })))
        .sort((a, b) => new Date(a.since) - new Date(b.since));
    return { sources, rows, total: sources.reduce((sum, source) => sum + (source.total ?? 0), 0), failed: sources.filter((source) => source.total === null).map((source) => source.label.toLowerCase()) };
}

// Each number opens the filtered list that shows exactly the records it counts.
async function loadSetup(signal) {
    const [studentsRes, groupsRes] = await Promise.all([
        axiosClient.get("/students", { signal }),
        axiosClient.get("/schedule-groups", { params: { status: "draft" }, signal }),
    ]);
    const { students } = studentsRes.data;
    return {
        withoutAdvisor: students.filter((student) => student.studentType === "advising" && !student.advisor).length,
        withoutGroup: students.filter((student) => student.studentType === "normal" && student.workflowStatus === "Not Started").length,
        draftGroups: (groupsRes.data.groups ?? []).length,
        statuses: WORKFLOW_STATUSES
            .map((status) => [status, students.filter((student) => student.studentType === "advising" && student.workflowStatus === status).length])
            .filter(([, count]) => count > 0),
    };
}

function studentsLink(params) {
    return `/staff/students?${new URLSearchParams(params)}`;
}

export default function CoordinatorDashboard() {
    const terms = useCurrentTerms();
    const decisions = useLoad(loadDecisions, { fallback: "We could not load the requests waiting for you." });
    const setup = useLoad(loadSetup, { fallback: "We could not load the student numbers." });
    const workload = useLoad(async (signal) => (await axiosClient.get("/pending-work", { params: { groupBy: "advisor" }, signal })).data.groups, { fallback: "We could not load advisor workload." });

    const advisors = (workload.data ?? []).filter((group) => group.key !== "none").sort((a, b) => b.count - a.count);

    return (
        <div>
            <PageHeader title="Dashboard" description={termSummary(terms)} />

            {setup.error && <Alert tone="error" action={<Button className="btn-sm" onClick={setup.reload}>Try again</Button>}>{setup.error}</Alert>}
            <StatStrip label="Work at a glance" items={[
                { label: "Waiting for your decision", value: decisions.data?.total, attention: decisions.data?.total > 0, to: "#decisions" },
                { label: "Students without an advisor", value: setup.data?.withoutAdvisor, attention: setup.data?.withoutAdvisor > 0, to: "/coordinator/advisor-assignments?advisor=none" },
                { label: "Students without a group", value: setup.data?.withoutGroup, attention: setup.data?.withoutGroup > 0, to: studentsLink({ studentType: "normal", workflowStatus: "Not Started" }) },
                { label: "Schedule groups in draft", value: setup.data?.draftGroups, attention: setup.data?.draftGroups > 0, to: "/coordinator/schedule-groups?status=draft" },
            ]} />

            <DashboardColumns
                main={<>
                    <ShowAll items={decisions.data?.rows ?? []} label="requests waiting for your decision">{(visible, button) => <Panel
                        id="decisions"
                        title="Waiting for your decision"
                        count={decisions.data?.total}
                        action={button}
                        footer={decisions.data?.sources.map((source) => <Link key={source.label} to={source.all}>{source.label}: {source.total ?? "unavailable"}</Link>)}
                    >
                        <PanelContent state={decisions} loadingLabel="Loading requests...">
                            {({ rows, total, failed }) => <>
                                {failed.length > 0 && <Alert tone="error" action={<Button className="btn-sm" onClick={decisions.reload}>Try again</Button>}>We could not load every request: {failed.join(", ")}.</Alert>}
                                {total > rows.length && <p className="dashboard-panel-description">{rows.length} of {total} are listed here. The links below open each full list.</p>}
                                {rows.length === 0
                                    ? failed.length === 0 && <EmptyState icon={CheckCircle2} title="You're all caught up" description="Extra-hours, slot-change, graduation-plan and exit-exam requests appear here." />
                                    : <WorkList items={visible.map((row) => ({
                                        key: `${row.type}-${row.id}`,
                                        title: row.student ?? "Student unavailable",
                                        meta: [row.detail, `Waiting since ${formatDateTime(row.since)}`].filter(Boolean).join(" · "),
                                        badge: <span className="badge badge-warning">{row.type}</span>,
                                        to: row.to,
                                    }))} />}
                            </>}
                        </PanelContent>
                    </Panel>}</ShowAll>
                    <PendingWorkSection />
                    <ExtraHoursDashboard coordinator />
                </>}
                side={<>
                    <ShowAll items={setup.data?.statuses ?? []} label="advising stages">{(visible, button) => <Panel title="Advising progress" action={button} footer={<Link to={studentsLink({ studentType: "advising" })}>All advising students</Link>}>
                        <PanelContent state={setup} loadingLabel="Loading progress...">
                            {({ statuses }) => statuses.length === 0
                                ? <EmptyState title="No advising students yet" />
                                : <BarList total={statuses.reduce((sum, [, count]) => sum + count, 0)} items={visible.map(([status, count]) => ({ label: status, count, to: studentsLink({ studentType: "advising", workflowStatus: status }) }))} />}
                        </PanelContent>
                    </Panel>}</ShowAll>
                    <ShowAll items={advisors} label="advisors">{(visible, button) => <Panel title="Students per advisor" action={button} footer={<Link to="/coordinator/advisors">All advisors</Link>}>
                        <PanelContent state={workload} loadingLabel="Loading advisor workload...">
                            {() => advisors.length === 0
                                ? <EmptyState icon={UserCog} title="No students are assigned yet" />
                                : <BarList total={advisors.reduce((sum, group) => sum + group.count, 0)} items={visible.map((group) => ({
                                    key: group.key,
                                    label: group.awaitingAction ? `${group.label} (${group.awaitingAction} awaiting action)` : group.label,
                                    count: group.count,
                                    to: studentsLink({ advisor: group.key, accountStatus: "active" }),
                                }))} />}
                        </PanelContent>
                    </Panel>}</ShowAll>
                    <ScheduleActivityPanel />
                </>}
            />
        </div>
    );
}
