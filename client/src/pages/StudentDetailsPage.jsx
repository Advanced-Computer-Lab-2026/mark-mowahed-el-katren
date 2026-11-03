import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, Calendar, CalendarDays, CheckCircle2, ClipboardList, Clock3, GraduationCap, UserRound } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import axiosClient from "../api/axiosClient.js";
import { useConfirm } from "../components/ui";
import "./AdminPages.css";
import "./AdvisorPages.css";
import "./StudentDirectory.css";

function requestError(error, fallback) {
    if (!error.response) return "We could not reach the server. Please try again.";
    return error.response.data?.message || fallback;
}

function formatDate(value) {
    if (!value) return "Not recorded";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not recorded";
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function fullTerm(term) {
    if (!term) return "No term recorded";
    return [term.academicYear, term.season].filter(Boolean).join(" · ") || "No term recorded";
}

function DetailField({ label, children }) {
    return (
        <div className="student-detail-field">
            <dt>{label}</dt>
            <dd>{children ?? "Not recorded"}</dd>
        </div>
    );
}

export default function StudentDetailsPage() {
    const confirm = useConfirm();
    const { studentId } = useParams();
    const location = useLocation();
    const { user } = useAuth();
    const [student, setStudent] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [accountMessage, setAccountMessage] = useState(null);
    const [savingAccountStatus, setSavingAccountStatus] = useState(false);
    const isAdministrator = user.permissionRole === "administrator";
    const backToDirectory = `/staff/students${location.search}`;

    useEffect(() => {
        let cancelled = false;

        async function loadStudent() {
            setLoading(true);
            setError("");
            try {
                const { data } = await axiosClient.get(`/students/${studentId}`);
                if (!cancelled) setStudent(data.student);
            } catch (requestFailure) {
                if (!cancelled) setError(requestError(requestFailure, "We could not load this student's details."));
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadStudent();
        return () => { cancelled = true; };
    }, [studentId]);

    async function updateAccountStatus() {
        if (!student) return;
        const nextStatus = !student.isActive;
        const action = nextStatus ? "activate" : "deactivate";
        const consequence = nextStatus
            ? "The student will be able to sign in again."
            : "The student will not be able to sign in. Their academic and scheduling history will be kept.";
        const confirmed = await confirm({
            title: `${action[0].toUpperCase()}${action.slice(1)} ${student.fullName}'s account?`,
            message: consequence,
            confirmLabel: `${action[0].toUpperCase()}${action.slice(1)} account`,
            danger: !nextStatus,
        });
        if (!confirmed) return;

        setSavingAccountStatus(true);
        setAccountMessage(null);
        try {
            const { data } = await axiosClient.patch(`/users/${student._id}/account-status`, { isActive: nextStatus });
            setStudent((current) => ({ ...current, ...data.user }));
            setAccountMessage({ type: "success", text: data.user.isActive ? "Account activated." : "Account deactivated." });
        } catch (requestFailure) {
            setAccountMessage({ type: "error", text: requestError(requestFailure, `We could not ${action} this account.`) });
        } finally {
            setSavingAccountStatus(false);
        }
    }

    if (loading) {
        return <div className="admin-page student-detail-page"><div className="state" role="status">Loading student details...</div></div>;
    }

    if (error || !student) {
        return (
            <div className="admin-page student-detail-page">
                <Link className="student-back-link" to={backToDirectory}><ArrowLeft size={16} /> Back to students</Link>
                <div className="student-directory-alert" role="alert">{error || "Student not found."}</div>
            </div>
        );
    }

    return (
        <div className="admin-page student-detail-page">
            <Link className="student-back-link" to={backToDirectory}><ArrowLeft size={16} /> Back to students</Link>

            <header className="student-detail-heading">
                <div>
                    <span className="eyebrow">Student record · {student.studentType === "advising" ? "Advising student" : "Normal student"}</span>
                    <h1>{student.fullName}</h1>
                    <p>{[student.studentId, student.email].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="student-detail-heading-badges">
                    <span className={student.isActive ? "badge badge-success" : "badge badge-danger-soft"}>
                        {student.isActive ? "Account active" : "Account inactive"}
                    </span>
                    <span className="badge badge-accent">{student.workflowStatus}</span>
                </div>
            </header>

            {accountMessage && (
                <div className={`student-directory-alert ${accountMessage.type}`} role={accountMessage.type === "error" ? "alert" : "status"}>
                    {accountMessage.text}
                </div>
            )}

            <div className="page-title-actions student-record-links">
                <Link className="btn btn-outline-primary" to={`/staff/student-schedules/${student._id}`}><Calendar size={16} /> Weekly schedule</Link>
                {student.studentType === "advising" && <>
                    <Link className="btn btn-outline-primary" to={`/staff/academic-history/${student._id}`}><GraduationCap size={16} /> Academic history</Link>
                    <Link className="btn btn-outline-primary" to={`/staff/student-preferences/${student._id}`}><ClipboardList size={16} /> Scheduling preferences</Link>
                </>}
            </div>

            <div className="student-detail-grid-layout">
                <section className="card admin-panel student-detail-section">
                    <div className="admin-panel-heading">
                        <div><h2><UserRound size={17} /> Student information</h2><p>Academic and contact details.</p></div>
                    </div>
                    <dl className="student-detail-fields">
                        <DetailField label="GUC email"><a href={`mailto:${student.email}`}>{student.email}</a></DetailField>
                        <DetailField label="Student ID">{student.studentId || "Not recorded"}</DetailField>
                        <DetailField label="Student type">{student.studentType === "advising" ? "Advising student" : "Normal student"}</DetailField>
                        <DetailField label="Major">{student.major || "Undeclared"}</DetailField>
                        <DetailField label="Current semester">{student.currentSemester}</DetailField>
                        <DetailField label="Faculty">{student.faculty}</DetailField>
                        <DetailField label="GPA">{student.gpa ?? "Not recorded"}</DetailField>
                        <DetailField label="Academic standing">{student.academicStanding}</DetailField>
                        <DetailField label="Transfer student">{student.isTransfer ? "Yes" : "No"}</DetailField>
                        {student.isTransfer && <DetailField label="Transfer note">{student.transferNote || "No note recorded"}</DetailField>}
                    </dl>
                </section>

                <section className="card admin-panel student-detail-section">
                    <div className="admin-panel-heading">
                        <div><h2><Clock3 size={17} /> Scheduling workflow</h2><p>Current status derived from schedule activity.</p></div>
                    </div>
                    <dl className="student-detail-fields student-detail-fields-single">
                        <DetailField label="Workflow status"><span className="badge badge-accent">{student.workflowStatus}</span></DetailField>
                        <DetailField label="Blocking step">{student.blockingStep}</DetailField>
                        <DetailField label="Last updated">{formatDate(student.lastUpdatedAt)}</DetailField>
                    </dl>

                    <div className="student-detail-subsection">
                        <h3><CalendarDays size={16} /> Latest schedule</h3>
                        {student.schedule ? (
                            <dl className="student-detail-fields">
                                <DetailField label="Term">{fullTerm(student.schedule.academicTerm)}</DetailField>
                                <DetailField label="Schedule status">{student.schedule.status?.replaceAll("_", " ")}</DetailField>
                                <DetailField label="Schedule type">{student.schedule.scheduleType}</DetailField>
                                <DetailField label="Courses">{student.schedule.courseCount}</DetailField>
                                {student.schedule.scheduleGroup && <DetailField label="Schedule group">Group {student.schedule.scheduleGroup.groupNumber}</DetailField>}
                            </dl>
                        ) : <p className="muted">No schedule has been created for this student.</p>}
                    </div>

                    <div className="student-detail-subsection">
                        <h3>Pending override requests</h3>
                        {student.pendingRequests?.length ? (
                            <ul className="student-request-list">
                                {student.pendingRequests.map((request) => (
                                    <li key={request._id}>
                                        <span className="badge badge-warning">{request.type.replaceAll("_", " ")}</span>
                                        <strong>{request.course?.canonicalCode || request.course?.title || "Course request"}</strong>
                                        <span>{request.reason}</span>
                                        <small>{fullTerm(request.academicTerm)} · Updated {formatDate(request.updatedAt)}</small>
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="muted">No pending override requests.</p>}
                    </div>
                </section>

                <section className="card admin-panel student-detail-section">
                    <div className="admin-panel-heading">
                        <div><h2><CheckCircle2 size={17} /> Account status</h2><p>Account access is separate from academic history.</p></div>
                    </div>
                    <div className="student-account-status-row">
                        <div>
                            <span className="muted">Current status</span>
                            <strong>{student.isActive ? "Active" : "Inactive"}</strong>
                            {!student.isActive && <small>Deactivated {formatDate(student.deactivatedAt)}</small>}
                        </div>
                        {isAdministrator && (
                            <button
                                className={student.isActive ? "btn admin-danger-button" : "btn btn-primary"}
                                type="button"
                                onClick={updateAccountStatus}
                                disabled={savingAccountStatus}
                            >
                                {savingAccountStatus ? "Saving..." : student.isActive ? "Deactivate account" : "Activate account"}
                            </button>
                        )}
                    </div>
                    {isAdministrator && <p className="student-account-note">Deactivation blocks sign-in and keeps the student's academic, scheduling, and audit history.</p>}
                </section>

                <section className="card admin-panel student-detail-section">
                    <div className="admin-panel-heading">
                        <div><h2>Assigned advisor</h2><p>Advisor currently responsible for this student.</p></div>
                    </div>
                    {student.advisor ? (
                        <div className="student-advisor-card">
                            <strong>{student.advisor.fullName}</strong>
                            <a href={`mailto:${student.advisor.email}`}>{student.advisor.email}</a>
                        </div>
                    ) : <p className="muted">No advisor is assigned.</p>}
                    {student.advisorHistory?.length > 0 && (
                        <div className="student-detail-subsection">
                            <h3>Advisor assignment history</h3>
                            <ol className="advisor-history">
                                {[...student.advisorHistory].reverse().map((entry, index) => (
                                    <li key={`${entry.advisor?._id || index}-${entry.assignedAt}`} className={!entry.unassignedAt ? "current" : ""}>
                                        <strong>{entry.advisor?.fullName || "Advisor"}</strong>
                                        <span>Assigned {formatDate(entry.assignedAt)} by {entry.assignedBy?.fullName || "staff"}</span>
                                        {entry.unassignedAt && <span>Unassigned {formatDate(entry.unassignedAt)}</span>}
                                    </li>
                                ))}
                            </ol>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
