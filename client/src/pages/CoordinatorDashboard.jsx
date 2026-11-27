import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import PendingWorkSection from "./coordinatorDashboard/PendingWorkSection.jsx";
import axiosClient from "../api/axiosClient.js";
import { Desk, DeskSection, GapList, TaskQueue, waitingFor } from "../components/patterns/Desk.jsx";
import { Alert, Button, EmptyState, LoadingState, PageHeader } from "../components/ui";
import useLoad from "../hooks/useLoad.js";
import { termSummary, useCurrentTerms } from "./dashboards/dashboardShared.jsx";

// Everything a coordinator decides. `all` is the full list for that kind of request.
const DECISIONS = [
    {
        key: "extra-hours",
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
        key: "slot-change",
        label: "Slot change",
        all: "/staff/slot-changes",
        async load(signal) {
            const { data } = await axiosClient.get("/overrides/list", { params: { status: "pending" }, signal });
            return {
                total: data.overrides.length,
                rows: data.overrides.map((request) => ({ id: request._id, student: request.student?.fullName, detail: [request.course?.canonicalCode, request.slotType && `${request.slotType} session`].filter(Boolean).join(" "), since: request.createdAt, to: `/staff/slot-changes/${request._id}` })),
            };
        },
    },
    {
        key: "graduation-plan",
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
        key: "exit-exam",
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
        .flatMap((result, index) => (result.value?.rows ?? []).map((row) => ({ ...row, type: DECISIONS[index].key })))
        .sort((a, b) => new Date(a.since) - new Date(b.since));
    return { sources, rows, failed: sources.filter((source) => source.total === null).map((source) => source.label.toLowerCase()) };
}

// Each gap opens the filtered list of exactly the records it counts.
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
    };
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

export default function CoordinatorDashboard() {
    const terms = useCurrentTerms();
    const decisions = useLoad(loadDecisions, { fallback: "We could not load the requests waiting for you." });
    const setup = useLoad(loadSetup, { fallback: "We could not check students and schedule groups." });

    const rows = decisions.data?.rows ?? [];
    const loadedTotal = decisions.data?.sources.reduce((sum, source) => sum + (source.total ?? 0), 0);
    const truncated = decisions.data && loadedTotal > rows.length;

    return (
        <div className="desk-page">
            <PageHeader title="Overview" description={termSummary(terms)} />
            <Desk>
                <DeskSection
                    id="decisions"
                    title="Waiting for your decision"
                    description={decisions.data ? (rows.length ? `${plural(loadedTotal, "request", "requests")}, oldest first. Open one to read it and decide.` : undefined) : undefined}
                >
                    {!decisions.data ? (
                        decisions.error
                            ? <Alert tone="error" action={<Button className="btn-sm" onClick={decisions.reload}>Try again</Button>}>{decisions.error}</Alert>
                            : <div className="card"><LoadingState label="Loading requests..." /></div>
                    ) : (
                        <TaskQueue
                            label="requests waiting for your decision"
                            groups={DECISIONS.map(({ key, label }) => ({ key, label }))}
                            items={rows.map((row) => ({
                                key: `${row.type}-${row.id}`,
                                group: row.type,
                                title: row.student ?? "Student unavailable",
                                meta: row.detail,
                                waiting: waitingFor(row.since),
                                actionLabel: "Decide",
                                to: row.to,
                            }))}
                            notice={<>
                                {decisions.data.failed.length > 0 && <Alert tone="error" action={<Button className="btn-sm" onClick={decisions.reload}>Try again</Button>}>We could not load every request: {decisions.data.failed.join(", ")}. The list below may be incomplete.</Alert>}
                                {truncated && <Alert tone="info">{rows.length} of {loadedTotal} are listed. The full lists below hold the rest.</Alert>}
                            </>}
                            empty={decisions.data.failed.length === 0 && <EmptyState icon={CheckCircle2} title="You're all caught up" description="Extra-hours, slot-change, graduation-plan and exit-exam requests appear here when they need you." />}
                            footer={<span className="muted">Full lists: {decisions.data.sources.map((source, index) => <span key={source.key}>{index > 0 && " · "}<Link to={source.all}>{source.label}</Link></span>)}</span>}
                        />
                    )}
                </DeskSection>

                <DeskSection title="Setup gaps">
                    {!setup.data ? (
                        setup.error
                            ? <Alert tone="error" action={<Button className="btn-sm" onClick={setup.reload}>Try again</Button>}>{setup.error}</Alert>
                            : <LoadingState label="Checking students and groups..." />
                    ) : (
                        <GapList
                            clear="Every advising student has an advisor, every normal student has a schedule group, and no group is left in draft."
                            items={[
                                { key: "advisor", count: setup.data.withoutAdvisor, text: (n) => `${plural(n, "advising student has", "advising students have")} no advisor.`, to: "/coordinator/advisor-assignments?advisor=none", actionLabel: "Assign advisors" },
                                { key: "group", count: setup.data.withoutGroup, text: (n) => `${plural(n, "normal student has", "normal students have")} no schedule group.`, to: "/staff/students?studentType=normal&workflowStatus=Not+Started", actionLabel: "Assign groups" },
                                { key: "draft", count: setup.data.draftGroups, text: (n) => `${plural(n, "schedule group is", "schedule groups are")} still a draft.`, to: "/coordinator/schedule-groups?status=draft", actionLabel: "Review groups" },
                            ]}
                        />
                    )}
                </DeskSection>

                <DeskSection title="Student progress" description="Every student's workflow status and what blocks it. Statuses come from completed actions and can't be edited here.">
                    <PendingWorkSection />
                </DeskSection>
            </Desk>
        </div>
    );
}
