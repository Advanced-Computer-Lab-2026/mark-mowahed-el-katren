import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, Calendar, ClipboardList, GraduationCap } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import {
    REQUEST_TYPE_LABELS,
    SCHEDULE_STATUS_LABELS,
    formatDateTime,
    formatPreference,
    formatTerm,
    initials,
    workflowBadgeClass,
} from "./advisingStudentsShared.js";
import "./AdvisingStudents.css";

function Facts({ items }) {
    return (
        <dl className="advising-facts">
            {items.map(([label, value]) => (
                <div key={label} style={{ display: "contents" }}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                </div>
            ))}
        </dl>
    );
}

export default function AdvisingStudentDetailPage() {
    const { id } = useParams();
    const { user } = useAuth();
    const location = useLocation();
    const backTo = `/advisor/students${location.state?.from ?? ""}`;
    const [student, setStudent] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState({ status: null, message: "" });
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let cancelled = false;

        async function load() {
            setLoading(true);
            setError({ status: null, message: "" });
            setStudent(null);
            try {
                const { data } = await axiosClient.get(`/advising-students/${id}`);
                if (!cancelled) setStudent(data.student);
            } catch (requestError) {
                if (cancelled) return;
                setError({
                    status: requestError.response?.status ?? null,
                    message: requestError.response?.data?.message || "Could not load this student.",
                });
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        load();
        return () => {
            cancelled = true;
        };
    }, [id, reloadKey]);

    const backLink = (
        <Link className="advising-back" to={backTo}><ArrowLeft size={16} /> Back to advising students</Link>
    );

    if (loading) {
        return (
            <section className="advising-page">
                {backLink}
                <div className="state" role="status">Loading student details…</div>
            </section>
        );
    }

    if (error.message) {
        return (
            <section className="advising-page">
                {backLink}
                <div className="advising-message advising-error" role="alert">
                    <span>{error.status === 404 ? "This advising student could not be found." : error.message}</span>
                    {error.status !== 404 && <button className="btn" type="button" onClick={() => setReloadKey((key) => key + 1)}>Try again</button>}
                </div>
            </section>
        );
    }

    const { schedule, schedulingPreferences, pendingRequests } = student;

    return (
        <section className="advising-page">
            {backLink}

            <header className="advising-hero">
                <span className="advising-avatar" aria-hidden="true">{initials(student.fullName)}</span>
                <div className="advising-hero-copy">
                    <span className="advising-eyebrow">Advising student</span>
                    <h1>{student.fullName}</h1>
                    <p>{[student.studentId, student.email].filter(Boolean).join(" · ")}</p>
                </div>
            </header>

            <div className="advising-badges">
                <span className={workflowBadgeClass(student.workflowStatus)}>{student.workflowStatus}</span>
                <span className="badge badge-accent">{student.major ?? "Major undeclared"}</span>
                <span className="badge">Semester {student.currentSemester}</span>
                {!student.isActive && <span className="badge badge-warning">Inactive account</span>}
            </div>

            <div className="advising-grid">
                <article className="card advising-section">
                    <h2>Student profile</h2>
                    <Facts
                        items={[
                            ["Student ID", <span className="mono" key="id">{student.studentId ?? "-"}</span>],
                            ["Email", student.email],
                            ["Faculty", student.faculty],
                            ["Major", student.major ?? "Undeclared"],
                            ["Current semester", student.currentSemester],
                            ["GPA", student.gpa.toFixed(2)],
                            [
                                "Academic standing",
                                <span className={`badge ${student.academicStanding === "Probation" ? "badge-warning" : "badge-success"}`} key="standing">
                                    {student.academicStanding}
                                </span>,
                            ],
                            ["Transfer student", student.isTransfer ? "Yes" : "No"],
                            ...(student.transferNote ? [["Transfer note", student.transferNote]] : []),
                        ]}
                    />
                </article>

                <article className="card advising-section">
                    <h2>Advising</h2>
                    <Facts
                        items={[
                            [
                                "Assigned advisor",
                                student.advisor ? (
                                    <span className="advising-person-copy">
                                        <span>{student.advisor.fullName}</span>
                                        <small>{student.advisor.email}</small>
                                    </span>
                                ) : "Not assigned",
                            ],
                            [
                                "Advising reasons",
                                student.advisingReasons.length > 0 ? (
                                    <span className="advising-badges">
                                        {student.advisingReasons.map((reason) => <span className="badge badge-accent" key={reason}>{reason}</span>)}
                                    </span>
                                ) : "None",
                            ],
                            ["Workflow status", <span className={workflowBadgeClass(student.workflowStatus)} key="wf">{student.workflowStatus}</span>],
                            ["Blocking step", student.blockingStep],
                            ["Last update", formatDateTime(student.lastUpdatedAt)],
                        ]}
                    />
                </article>

                <article className="card advising-section">
                    <h2>Schedule</h2>
                    {schedule ? (
                        <Facts
                            items={[
                                ["Status", SCHEDULE_STATUS_LABELS[schedule.status] ?? schedule.status],
                                ["Academic term", formatTerm(schedule.academicTerm)],
                                ["Courses", schedule.courseCount],
                                ["Ready for review", formatDateTime(schedule.readyForReviewAt)],
                                ["Last updated", formatDateTime(schedule.updatedAt)],
                            ]}
                        />
                    ) : (
                        <p className="advising-muted">No schedule has been created for this student yet.</p>
                    )}
                </article>

                <article className="card advising-section">
                    <h2>Pending requests</h2>
                    {pendingRequests.length > 0 ? (
                        <ul className="advising-list">
                            {pendingRequests.map((request) => (
                                <li key={request._id}>
                                    <div className="advising-list-head">
                                        <strong>{request.course ? `${request.course.canonicalCode} · ${request.course.title}` : "Course unavailable"}</strong>
                                        <span className="badge badge-warning">{REQUEST_TYPE_LABELS[request.type] ?? request.type}</span>
                                    </div>
                                    <span className="advising-sub">{request.reason}</span>
                                    <small className="advising-sub">Requested {formatDateTime(request.createdAt)}</small>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="advising-muted">This student has no pending requests.</p>
                    )}
                </article>

                <article className="card advising-section advising-wide">
                    <h2>Scheduling preferences</h2>
                    {schedulingPreferences ? (
                        <>
                            <p className="advising-sub">
                                {formatTerm(schedulingPreferences.academicTerm)} · submitted {formatDateTime(schedulingPreferences.submittedAt)}
                            </p>
                            {schedulingPreferences.preferences.length > 0 ? (
                                <ul className="advising-list">
                                    {schedulingPreferences.preferences.map((item) => (
                                        <li key={`${item.priority}-${item.type}`}>
                                            <div className="advising-list-head">
                                                <span>{formatPreference(item)}</span>
                                                <span className="badge">Priority {item.priority}</span>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="advising-muted">No individual preferences were ranked.</p>
                            )}
                            {schedulingPreferences.note && <p className="advising-note">{schedulingPreferences.note}</p>}
                        </>
                    ) : (
                        <p className="advising-muted">This student has not submitted scheduling preferences.</p>
                    )}
                </article>
            </div>

            <div className="advising-links">
                {student.isActive && user.inAdvisingSystem && String(student.advisor?._id) === String(user._id) && <Link className="btn btn-outline-primary" to={`/advisor/extra-hours/new?studentId=${student._id}`}><ClipboardList size={16} /> Request extra hours</Link>}
                <Link className="btn btn-outline-primary" to={`/staff/academic-history/${student._id}`}><GraduationCap size={16} /> Academic history</Link>
                <Link className="btn btn-outline-primary" to={`/staff/student-preferences/${student._id}`}><ClipboardList size={16} /> Scheduling preferences</Link>
                <Link className="btn btn-outline-primary" to={`/staff/student-schedules/${student._id}`}><Calendar size={16} /> Weekly schedule</Link>
            </div>
        </section>
    );
}
