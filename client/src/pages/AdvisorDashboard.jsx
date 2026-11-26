import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ChevronRight, GraduationCap, Inbox, Users, XCircle } from "lucide-react";
import ExtraHoursDashboard from "./extraHours/ExtraHoursDashboard.jsx";
import axiosClient from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { BarList, DashboardColumns, Panel, PanelContent, SHOWN, ShowAll, StatStrip, ViewAllLink, WorkList } from "../components/patterns/Dashboard.jsx";
import { Alert, Button, EmptyState, PageHeader, useConfirm } from "../components/ui";
import useLoad from "../hooks/useLoad.js";
import { termSummary, useCurrentTerms } from "./dashboards/dashboardShared.jsx";
import { REQUEST_TYPE_LABELS, SCHEDULE_STATUS_LABELS, formatDateTime, workflowBadgeClass } from "./students/studentsShared.js";
import "./AdvisorDashboard.css";

const STATUS_BADGES = { approved: "badge-success", rejected: "badge-danger" };
const STATUS_LABELS = { approved: "Approved", rejected: "Rejected" };
const SLOT_TYPE_LABELS = { lecture: "Lecture", tutorial: "Tutorial", lab: "Lab" };
const MY_STUDENTS = "/advisor/students?advisor=me";

// What the advisor does next, most urgent first. Decisions have their own panel.
const NEXT_STEPS = [
    ["Reopened", "Finish the reopened schedule and mark it ready again"],
    ["Not Started", "Create a draft schedule"],
    ["Draft", "Finish the draft and mark it ready for review"],
];
const NEXT_STEP = Object.fromEntries(NEXT_STEPS);
const STEP_ORDER = NEXT_STEPS.map(([status]) => status);

function needsAdvisor(students) {
    return students
        .filter((student) => student.isActive && NEXT_STEP[student.workflowStatus])
        .sort((a, b) => STEP_ORDER.indexOf(a.workflowStatus) - STEP_ORDER.indexOf(b.workflowStatus) || new Date(a.lastUpdatedAt) - new Date(b.lastUpdatedAt));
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
            <summary className="advisor-work-row"><Inbox size={18} aria-hidden="true" /><span>Decision history</span><strong>{resolved.length} decided</strong><ChevronRight className="advisor-work-chevron" size={16} aria-hidden="true" /></summary>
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
    const overrides = useLoad(async (signal) => (await axiosClient.get("/overrides/advisor", { signal })).data.overrides, { fallback: "We could not load your requests." });
    const students = useLoad(async (signal) => (inSystem ? (await axiosClient.get("/advising-students", { params: { advisor: "me" }, signal })).data.students : []), { key: String(inSystem), fallback: "We could not load your students." });
    const slotChanges = useLoad(async (signal) => (inSystem ? (await axiosClient.get("/overrides/list", { params: { status: "pending" }, signal })).data.overrides : []), { key: String(inSystem), fallback: "We could not load slot-change requests." });
    const plans = useLoad(async (signal) => (inSystem ? (await axiosClient.get("/graduation-plans", { params: { status: "draft" }, signal })).data.plans : []), { key: String(inSystem), fallback: "We could not load graduation plans." });
    const [savingId, setSavingId] = useState("");
    const [result, setResult] = useState(null);
    const decisionsHeading = useRef(null);

    async function resolve(request, action) {
        setSavingId(request._id);
        setResult(null);
        try {
            await axiosClient.put(`/overrides/${request._id}/resolve`, { action });
            setResult({ tone: "success", text: `${action === "approve" ? "Approved" : "Rejected"} ${requestLabel(request)}.` });
            overrides.reload();
            students.reload();
            // The buttons are about to disappear, so keep the keyboard in this panel.
            decisionsHeading.current?.focus();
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

    const pending = overrides.data?.filter((request) => request.status === "pending");
    const withStatus = (status) => students.data?.filter((student) => student.scheduleStatus === status).length;
    const decisions = pending && slotChanges.data ? pending.length + slotChanges.data.length : null;
    const notStarted = withStatus("not_started");

    const decisionsPanel = (
        <ShowAll items={[...(pending ?? []), ...(slotChanges.data ?? [])]} label="requests waiting for your decision">{(visible, button) => <Panel
            id="decisions"
            title="Waiting for your decision"
            count={decisions}
            action={button}
            headingRef={decisionsHeading}
            footer={inSystem && <Link to="/staff/slot-changes">All slot-change requests</Link>}
        >
            <PanelContent state={overrides} loadingLabel="Loading your requests...">
                {() => pending.some((request) => visible.includes(request)) && (
                    <ul className="advisor-home-requests">
                        {pending.filter((request) => visible.includes(request)).map((request) => (
                            <li key={request._id}>
                                <div className="advisor-home-request-head">
                                    <div>
                                        <StudentLink student={request.student} />
                                        <small>{[request.student?.studentId, request.student?.email].filter(Boolean).join(" · ")}</small>
                                    </div>
                                    <small>{formatDateTime(request.createdAt)}</small>
                                </div>
                                <p className="advisor-home-course">
                                    <strong>{request.course ? `${request.course.canonicalCode} · ${request.course.title}` : "Course unavailable"}</strong>
                                    <span className="badge badge-warning">{REQUEST_TYPE_LABELS[request.type] ?? request.type}</span>
                                </p>
                                <p className="advisor-home-reason">{request.reason}</p>
                                <div className="advisor-home-actions">
                                    <Button className="btn-outline-danger" icon={XCircle} disabled={Boolean(savingId)} onClick={() => reject(request)} aria-label={`Reject ${requestLabel(request)}`}>Reject</Button>
                                    <Button variant="primary" icon={CheckCircle2} loading={savingId === request._id} disabled={Boolean(savingId)} onClick={() => resolve(request, "approve")} aria-label={`Approve ${requestLabel(request)}`}>Approve</Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </PanelContent>
            <PanelContent state={slotChanges} loadingLabel="Loading slot-change requests...">
                {(rows) => rows.some((request) => visible.includes(request)) && <WorkList items={rows.filter((request) => visible.includes(request)).map((request) => ({
                    key: request._id,
                    title: request.student?.fullName ?? "Student unavailable",
                    meta: `${request.course?.canonicalCode ?? "Course unavailable"} · ${SLOT_TYPE_LABELS[request.slotType] ?? "Session"} change · Sent ${formatDateTime(request.createdAt)}`,
                    badge: <span className="badge badge-warning">Slot change</span>,
                    to: `/staff/slot-changes/${request._id}`,
                }))} />}
            </PanelContent>
            {decisions === 0 && <EmptyState icon={CheckCircle2} title="You're all caught up" description="New requests from your students appear here." />}
            {overrides.data && <DecisionHistory resolved={overrides.data.filter((request) => request.status !== "pending")} />}
        </Panel>}</ShowAll>
    );

    const waitingStudents = needsAdvisor(students.data ?? []);
    const studentsPanel = (
        <ShowAll items={waitingStudents} label="students who need you next">{(visible, button) => <Panel title="Students who need you next" count={students.data ? waitingStudents.length : null} action={button} footer={<Link to={MY_STUDENTS}>All my students</Link>}>
            <PanelContent state={students} loadingLabel="Loading your students...">
                {(rows) => {
                    if (rows.length === 0) return <EmptyState icon={Users} title="No students yet" description="A coordinator assigns advising students to you." />;
                    if (waitingStudents.length === 0) return <EmptyState icon={CheckCircle2} title="Nothing to prepare" description="Every schedule is with the student or processed." />;
                    return <WorkList items={visible.map((student) => ({
                        key: student._id,
                        title: student.fullName,
                        meta: `${student.studentId ?? "No student ID"} · ${NEXT_STEP[student.workflowStatus]}`,
                        badge: <span className={workflowBadgeClass(student.workflowStatus)}>{student.workflowStatus}</span>,
                        to: `/advisor/students/${student._id}/schedule`,
                    }))} />;
                }}
            </PanelContent>
        </Panel>}</ShowAll>
    );
    const stages = Object.entries(SCHEDULE_STATUS_LABELS).map(([status, label]) => ({ key: status, label, count: withStatus(status), to: `${MY_STUDENTS}&scheduleStatus=${status}` }));

    return (
        <div>
            <PageHeader title="Dashboard" description={termSummary(terms)} />
            {result && <Alert tone={result.tone} onDismiss={() => setResult(null)}>{result.text}</Alert>}
            {!inSystem && <Alert tone="warning">You aren't in the advising system, so you have no advising students. A coordinator can add you.</Alert>}

            <StatStrip label="Your students at a glance" items={[
                { label: "My students", value: students.data?.length, to: inSystem ? MY_STUDENTS : undefined },
                { label: "Need a draft", value: notStarted, attention: notStarted > 0, to: inSystem ? `${MY_STUDENTS}&scheduleStatus=not_started` : undefined },
                { label: "With the student for review", value: withStatus("ready_for_student_review"), to: inSystem ? `${MY_STUDENTS}&scheduleStatus=ready_for_student_review` : undefined },
                { label: "Waiting for your decision", value: decisions, attention: decisions > 0, to: "#decisions" },
            ]} />

            <DashboardColumns
                main={<>{decisionsPanel}{inSystem && studentsPanel}</>}
                side={inSystem ? <>
                    <ShowAll items={stages} label="schedule stages">{(visible, button) => <Panel title="Schedule progress" action={button} footer={<Link to={MY_STUDENTS}>All my students</Link>}>
                        <PanelContent state={students} loadingLabel="Loading progress...">
                            {(rows) => rows.length === 0
                                ? <EmptyState title="No students yet" />
                                : <BarList items={visible} total={rows.length} />}
                        </PanelContent>
                    </Panel>}</ShowAll>
                    <ExtraHoursDashboard />
                    <Panel title="Graduation plans to finish" count={plans.data?.length} action={plans.data && <ViewAllLink count={plans.data.length} label="graduation plans to finish" to="/advisor/graduation-plans?status=draft" />} footer={<Link to="/advisor/graduation-plans">All graduation plans</Link>}>
                        <PanelContent state={plans} loadingLabel="Loading graduation plans...">
                            {(rows) => rows.length === 0
                                ? <EmptyState icon={GraduationCap} title="No drafts to finish" />
                                : <WorkList items={rows.slice(0, SHOWN).map((plan) => ({ key: plan._id, title: plan.student?.fullName ?? "Student unavailable", meta: `${plan.entries.length} planned ${plan.entries.length === 1 ? "course" : "courses"}`, to: `/advisor/graduation-plans/${plan._id}` }))} />}
                        </PanelContent>
                    </Panel>
                </> : <ExtraHoursDashboard />}
            />
        </div>
    );
}
