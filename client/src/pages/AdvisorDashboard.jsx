import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ChevronRight, Inbox, XCircle } from "lucide-react";
import { EXTRA_HOURS_LABELS, SETTLEMENT_STATUS_LABELS, displayStatus } from "./extraHours/extraHoursShared.jsx";
import axiosClient from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { Desk, DeskSection, TaskQueue, waitingFor } from "../components/patterns/Desk.jsx";
import MetricStrip from "../components/patterns/MetricStrip.jsx";
import { Alert, Button, EmptyState, LoadingState, PageHeader, useConfirm } from "../components/ui";
import useLoad from "../hooks/useLoad.js";
import { termSummary, useCurrentTerms } from "./dashboards/dashboardShared.jsx";
import { REQUEST_TYPE_LABELS, SCHEDULE_STATUS_LABELS, formatDateTime } from "./students/studentsShared.js";
import "./AdvisorDashboard.css";

const STATUS_BADGES = { approved: "badge-success", rejected: "badge-danger" };
const STATUS_LABELS = { approved: "Approved", rejected: "Rejected" };
const SLOT_TYPE_LABELS = { lecture: "Lecture", tutorial: "Tutorial", lab: "Lab" };
const MY_STUDENTS = "/advisor/students?advisor=me";

// What the advisor prepares next, most urgent first. Decisions come before all of these.
const NEXT_STEPS = [
    ["Reopened", "Finish the reopened schedule and mark it ready again", "Finish"],
    ["Not Started", "Create a draft schedule", "Start draft"],
    ["Draft", "Finish the draft and mark it ready for review", "Continue"],
];
const NEXT_STEP = Object.fromEntries(NEXT_STEPS.map(([status, text, action]) => [status, { text, action }]));
const STEP_ORDER = NEXT_STEPS.map(([status]) => status);

const QUEUE_GROUPS = [
    { key: "decision", label: "Decisions" },
    { key: "handover", label: "New handovers" },
    { key: "schedule", label: "Schedules to prepare" },
    { key: "plan", label: "Plans to finish" },
];

const FINISHED = ["paid", "deferred", "rejected", "withdrawn", "cancelled", "refunded"];
const EXTRA_HOURS_GROUPS = [{ key: "open", label: "In progress" }, { key: "finished", label: "Finished" }];

/** The extra-hours requests this advisor sent, in progress first, as desk rows (2026-11-27). */
function ExtraHoursSection() {
    const { user } = useAuth();
    // Advisors can see every advising student's requests; this section is the ones this advisor sent.
    const requests = useLoad(async (signal) => (await axiosClient.get("/extra-hours/requests", { params: { limit: 50, sort: "waiting", advisor: user._id }, signal })).data, { key: String(user._id), fallback: "We could not load your extra-hours requests." });
    if (!requests.data) {
        return (
            <DeskSection title="Extra-hours requests you sent">
                {requests.error ? <Alert tone="error" action={<Button className="btn-sm" onClick={requests.reload}>Try again</Button>}>{requests.error}</Alert> : <LoadingState label="Loading extra-hours requests..." />}
            </DeskSection>
        );
    }
    const rows = requests.data.records.map((request) => {
        const status = displayStatus(request);
        const finished = FINISHED.includes(status);
        return { finished, item: {
            key: request.id,
            group: finished ? "finished" : "open",
            title: request.student?.fullName ?? "Student unavailable",
            meta: [request.requestedCourses.map((course) => course.canonicalCode).join(", "), `+${request.totalExtraHours} hours`, EXTRA_HOURS_LABELS[status] ?? SETTLEMENT_STATUS_LABELS[status] ?? status].join(" · "),
            waiting: status === "pending" ? waitingFor(request.createdAt) : null,
            actionLabel: "Open",
            to: `/advisor/students/${request.student?.id}/extra-hours/${request.id}`,
        } };
    }).sort((a, b) => a.finished - b.finished).map(({ item }) => item);
    const total = requests.data.pagination?.total ?? rows.length;
    return (
        <DeskSection title="Extra-hours requests you sent" description="A coordinator decides them; the student then chooses how to pay.">
            <TaskQueue
                label="extra-hours requests you sent"
                groups={EXTRA_HOURS_GROUPS}
                groupInMeta={false}
                limit={4}
                items={rows}
                notice={total > rows.length && <Alert tone="info">The {rows.length} most recent of {total} are listed.</Alert>}
                footer={<span className="muted">Full list: <Link to={`/advisor/extra-hours?advisor=${user._id}`}>Extra-hours requests you sent</Link></span>}
                empty={<EmptyState title="No extra-hours requests yet" description="Create one from an assigned student's Extra hours tab." />}
            />
        </DeskSection>
    );
}

/** "3 decisions, 5 schedules to prepare and 1 plan to finish." Only what is there, in queue order. */
function queueSummary(decisions, handovers, schedules, plans) {
    const parts = [
        decisions && `${decisions} ${decisions === 1 ? "decision" : "decisions"}, oldest first`,
        handovers && `${handovers} new ${handovers === 1 ? "handover" : "handovers"}`,
        schedules && `${schedules} ${schedules === 1 ? "schedule" : "schedules"} to prepare`,
        plans && `${plans} ${plans === 1 ? "plan" : "plans"} to finish`,
    ].filter(Boolean);
    const text = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

function requestLabel(request) {
    return `${request.course?.canonicalCode ?? "this course"} for ${request.student?.fullName ?? "this student"}`;
}

function StudentLink({ student }) {
    if (!student) return <span className="muted">Student unavailable</span>;
    return <Link className="advisor-home-student" to={`/advisor/students/${student._id}`}>{student.fullName}</Link>;
}

function DecisionHistory({ resolved }) {
    return (
        <details className="advisor-work-disclosure">
            <summary className="advisor-work-row"><Inbox size={18} aria-hidden="true" /><span>Course exception decisions you made</span><strong>{resolved.length}</strong><ChevronRight className="advisor-work-chevron" size={16} aria-hidden="true" /></summary>
            <div className="advisor-home-card">
                {resolved.length === 0 ? (
                    <EmptyState icon={Inbox} title="No decisions yet" description="Requests you approve or reject are listed here." />
                ) : (
                    <div className="advisor-home-table-wrap">
                        <table className="table advisor-home-table">
                            <thead>
                                <tr>
                                    <th scope="col">Student</th>
                                    <th scope="col">Course</th>
                                    <th scope="col">Type</th>
                                    <th scope="col">Decision</th>
                                    <th scope="col">Decided</th>
                                </tr>
                            </thead>
                            <tbody>
                                {resolved.map((request) => (
                                    <tr key={request._id}>
                                        <td><StudentLink student={request.student} /></td>
                                        <td>{request.course?.canonicalCode ?? "Course unavailable"}</td>
                                        <td>{REQUEST_TYPE_LABELS[request.type] ?? request.type}</td>
                                        <td><span className={`badge ${STATUS_BADGES[request.status] ?? ""}`}>{STATUS_LABELS[request.status] ?? request.status}</span></td>
                                        <td>{formatDateTime(request.updatedAt)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </details>
    );
}

export default function AdvisorDashboard() {
    const confirm = useConfirm();
    const { user } = useAuth();
    // The student, slot-change and plan APIs refuse advisors outside the advising system.
    const inSystem = Boolean(user.inAdvisingSystem);
    const terms = useCurrentTerms();
    const overrides = useLoad(async (signal) => (await axiosClient.get("/overrides/advisor", { signal })).data.overrides, { fallback: "We could not load your override requests." });
    const students = useLoad(async (signal) => (inSystem ? (await axiosClient.get("/advising-students", { params: { advisor: "me" }, signal })).data.students : []), { key: String(inSystem), fallback: "We could not load your students." });
    const slotChanges = useLoad(async (signal) => (inSystem ? (await axiosClient.get("/overrides/list", { params: { status: "pending" }, signal })).data.overrides : []), { key: String(inSystem), fallback: "We could not load slot-change requests." });
    const plans = useLoad(async (signal) => (inSystem ? (await axiosClient.get("/graduation-plans", { params: { status: "draft" }, signal })).data.plans : []), { key: String(inSystem), fallback: "We could not load graduation plans." });
    // A handover is new until its assignment notification is read.
    const assignments = useLoad(async (signal) => (inSystem ? (await axiosClient.get("/notifications", { params: { unreadOnly: "true", limit: 100 }, signal })).data.notifications.filter((item) => item.relatedResource === "advisor_handover") : []), { key: String(inSystem), fallback: "We could not load new handovers." });
    const [savingId, setSavingId] = useState("");
    const [result, setResult] = useState(null);
    const queueHeading = useRef(null);

    async function resolve(request, action) {
        setSavingId(request._id);
        setResult(null);
        try {
            await axiosClient.put(`/overrides/${request._id}/resolve`, { action });
            setResult(null);
            overrides.reload();
            students.reload();
            // The buttons are about to disappear, so keep the keyboard near the queue.
            queueHeading.current?.focus();
        } catch (error) {
            setResult({ tone: "error", text: error.response?.data?.message || (error.response ? "We could not update this request." : "We could not reach the server.") });
            // Someone or something else may have changed it, so show what is true now.
            if (error.response?.status === 409) overrides.reload();
        } finally {
            setSavingId("");
        }
    }

    async function reject(request) {
        const confirmed = await confirm({
            title: `Reject ${requestLabel(request)}?`,
            message: "The student will see this request as rejected. This can't be changed afterwards.",
            confirmLabel: "Reject request",
            danger: true,
        });
        if (confirmed) resolve(request, "reject");
    }

    // One queue: decisions (oldest first), then schedules to prepare, then plans to finish.
    const pendingOverrides = (overrides.data ?? []).filter((request) => request.status === "pending");
    const decisionItems = [
        ...pendingOverrides.map((request) => ({ since: request.createdAt, item: {
            key: `override-${request._id}`,
            group: "decision",
            content: (
                <div className="advisor-home-request">
                    <div className="advisor-home-request-head">
                        <div>
                            <StudentLink student={request.student} />
                            <small>Course exception · {[request.student?.studentId, `waiting ${waitingFor(request.createdAt)}`].filter(Boolean).join(" · ")}</small>
                        </div>
                    </div>
                    <p className="advisor-home-course">
                        <strong>{request.course ? `${request.course.canonicalCode} · ${request.course.title}` : "Course unavailable"}</strong>
                        <span className="badge">{REQUEST_TYPE_LABELS[request.type] ?? request.type}</span>
                    </p>
                    <p className="advisor-home-reason">{request.reason}</p>
                    <div className="advisor-home-actions">
                        <Button variant="outline-danger" icon={XCircle} disabled={Boolean(savingId)} onClick={() => reject(request)} aria-label={`Reject ${requestLabel(request)}`}>Reject</Button>
                        <Button variant="primary" icon={CheckCircle2} loading={savingId === request._id} disabled={Boolean(savingId)} onClick={() => resolve(request, "approve")} aria-label={`Approve ${requestLabel(request)}`}>Approve</Button>
                    </div>
                </div>
            ),
        } })),
        ...(slotChanges.data ?? []).map((request) => ({ since: request.createdAt, item: {
            key: `slot-${request._id}`,
            group: "decision",
            title: request.student?.fullName ?? "Student unavailable",
            meta: `Slot change · ${request.course?.canonicalCode ?? "Course unavailable"} ${(SLOT_TYPE_LABELS[request.slotType] ?? "session").toLowerCase()}`,
            waiting: waitingFor(request.createdAt),
            actionLabel: "Decide",
            to: `/staff/slot-changes/${request._id}`,
        } })),
    ].sort((a, b) => new Date(a.since) - new Date(b.since)).map(({ item }) => item);

    const scheduleItems = (students.data ?? [])
        .filter((student) => student.isActive && NEXT_STEP[student.workflowStatus])
        .sort((a, b) => STEP_ORDER.indexOf(a.workflowStatus) - STEP_ORDER.indexOf(b.workflowStatus) || new Date(a.lastUpdatedAt) - new Date(b.lastUpdatedAt))
        .map((student) => ({
            key: `student-${student._id}`,
            group: "schedule",
            title: student.fullName,
            // The button already says what to do, so the row tells students apart instead of repeating it.
            meta: [student.studentId ?? "No student ID", student.major || "Major undeclared", student.currentSemester ? `Semester ${student.currentSemester}` : null, student.workflowStatus === "Reopened" ? "Reopened" : null].filter(Boolean).join(" · "),
            actionLabel: NEXT_STEP[student.workflowStatus].action,
            to: `/advisor/students/${student._id}/schedule`,
        }));

    const planItems = (plans.data ?? []).map((plan) => ({
        key: `plan-${plan._id}`,
        group: "plan",
        title: plan.student?.fullName ?? "Student unavailable",
        meta: `Private draft · ${plan.entries.length} planned ${plan.entries.length === 1 ? "course" : "courses"}`,
        actionLabel: "Continue",
        to: `/advisor/graduation-plans/${plan._id}`,
    }));

    // Newest notification per student, and only while the student is still this advisor's.
    const assigned = new Map((students.data ?? []).map((student) => [student._id, student]));
    const handoverItems = (assignments.data ?? [])
        .filter((item, index, all) => assigned.has(item.relatedResourceId) && all.findIndex((other) => other.relatedResourceId === item.relatedResourceId) === index)
        .map((item) => ({
            key: `handover-${item.relatedResourceId}`,
            group: "handover",
            title: assigned.get(item.relatedResourceId).fullName,
            meta: [assigned.get(item.relatedResourceId).studentId, "Newly assigned to you"].filter(Boolean).join(" · "),
            actionLabel: "Open handover",
            to: `/advisor/students/${item.relatedResourceId}/handover?notification=${item._id}`,
        }));

    const sources = [overrides, students, slotChanges, plans, assignments];
    const loading = sources.some((state) => !state.data && !state.error);
    const failed = sources.filter((state) => state.error);
    const items = [...decisionItems, ...handoverItems, ...scheduleItems, ...planItems];
    const withStatus = (status) => students.data?.filter((student) => student.scheduleStatus === status).length;

    return (
        <div className="desk-page">
            <PageHeader title="Overview" description={termSummary(terms)} />
            {result && <Alert tone={result.tone} onDismiss={() => setResult(null)}>{result.text}</Alert>}
            {!inSystem && <Alert tone="warning">You aren't in the advising system, so you have no advising students. A coordinator can add you.</Alert>}
            <Desk>
                <section className="desk-section" aria-labelledby="advisor-queue-heading">
                    <div className="desk-section-head">
                        <div>
                            <h2 id="advisor-queue-heading" ref={queueHeading} tabIndex={-1}>Waiting for you</h2>
                            {items.length > 0 && <p>{queueSummary(decisionItems.length, handoverItems.length, scheduleItems.length, planItems.length)}</p>}
                        </div>
                    </div>
                    {loading && items.length === 0 ? <div className="card"><LoadingState label="Loading your work..." /></div> : (
                        <TaskQueue
                            label="work waiting for you"
                            groups={QUEUE_GROUPS}
                            groupInMeta={false}
                            items={items}
                            notice={failed.length > 0 && <Alert tone="error" action={<Button className="btn-sm" onClick={() => failed.forEach((state) => state.reload())}>Try again</Button>}>{failed.map((state) => state.error).join(" ")} The list below may be incomplete.</Alert>}
                            empty={failed.length === 0 && <EmptyState icon={CheckCircle2} title="You're all caught up" description="New requests, schedules to prepare and plans to finish appear here." />}
                            footer={inSystem && <span className="muted">Full lists: <Link to="/staff/slot-changes">Slot changes</Link> · <Link to={MY_STUDENTS}>My students</Link> · <Link to="/advisor/graduation-plans">Graduation plans</Link></span>}
                        />
                    )}
                    {overrides.data && overrides.data.some((request) => request.status !== "pending") && <DecisionHistory resolved={overrides.data.filter((request) => request.status !== "pending")} />}
                </section>

                {inSystem && (
                    <DeskSection title="Your students">
                        {students.error && !students.data
                            ? <Alert tone="error" action={<Button className="btn-sm" onClick={students.reload}>Try again</Button>}>{students.error}</Alert>
                            : <MetricStrip label="Your students by schedule status" items={[
                                { key: "all", label: "Assigned to you", value: students.data?.length, to: MY_STUDENTS },
                                ...Object.entries(SCHEDULE_STATUS_LABELS).map(([status, label]) => ({
                                    key: status,
                                    label,
                                    value: withStatus(status),
                                    // Only "not started" asks the advisor to act.
                                    tone: status === "not_started" && withStatus(status) > 0 ? "warning" : undefined,
                                    to: `${MY_STUDENTS}&scheduleStatus=${status}`,
                                })),
                            ]} />}
                    </DeskSection>
                )}

                <ExtraHoursSection />
            </Desk>
        </div>
    );
}
