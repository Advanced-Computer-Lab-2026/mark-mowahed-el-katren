import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ExternalLink, Inbox, XCircle } from "lucide-react";
import ExtraHoursDashboard from "./extraHours/ExtraHoursDashboard.jsx";
import axiosClient from "../api/axiosClient.js";
import { Alert, Button, EmptyState, ErrorState, LoadingState, PageHeader, useConfirm } from "../components/ui";
import { REQUEST_TYPE_LABELS, formatDateTime } from "./students/studentsShared.js";
import "./AdvisorDashboard.css";

const STATUS_BADGES = { approved: "badge-success", rejected: "badge-danger" };
const STATUS_LABELS = { approved: "Approved", rejected: "Rejected" };

function requestLabel(request) {
    return `${request.course?.canonicalCode ?? "this course"} for ${request.student?.fullName ?? "this student"}`;
}

function StudentLink({ student }) {
    if (!student) return <span className="muted">Student unavailable</span>;
    return <Link className="advisor-home-student" to={`/advisor/students/${student._id}`}>{student.fullName}</Link>;
}

export default function AdvisorDashboard() {
    const confirm = useConfirm();
    const [requests, setRequests] = useState(null);
    const [notifications, setNotifications] = useState([]);
    const [loadError, setLoadError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [savingId, setSavingId] = useState("");
    const [result, setResult] = useState(null);
    const reload = useCallback(() => setReloadKey((key) => key + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        setLoadError("");
        axiosClient.get("/overrides/advisor", { signal: controller.signal })
            .then(({ data }) => setRequests(data.overrides))
            .catch((error) => {
                if (controller.signal.aborted) return;
                setLoadError(error.response?.data?.message || (error.response ? "We could not load your requests." : "We could not reach the server."));
            });
        // Requests are the page's job, so failing to load these only hides them.
        axiosClient.get("/notifications", { params: { limit: 5 }, signal: controller.signal })
            .then(({ data }) => setNotifications(data.notifications))
            .catch(() => {});
        return () => controller.abort();
    }, [reloadKey]);

    async function resolve(request, action) {
        setSavingId(request._id);
        setResult(null);
        try {
            const { data } = await axiosClient.put(`/overrides/${request._id}/resolve`, { action });
            setRequests((current) => current.map((item) => (item._id === request._id ? { ...item, status: data.override.status, updatedAt: data.override.updatedAt } : item)));
            setResult({ tone: "success", text: `${action === "approve" ? "Approved" : "Rejected"} ${requestLabel(request)}.` });
        } catch (error) {
            setResult({ tone: "error", text: error.response?.data?.message || (error.response ? "We could not update this request." : "We could not reach the server.") });
            // Someone or something else may have changed it, so show what is true now.
            if (error.response?.status === 409) reload();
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

    const pending = requests?.filter((request) => request.status === "pending") ?? [];
    const resolved = requests?.filter((request) => request.status !== "pending") ?? [];

    return (
        <div className="advisor-home">
            <PageHeader title="Dashboard" />

            {result && <Alert tone={result.tone} onDismiss={() => setResult(null)}>{result.text}</Alert>}

            {loadError ? (
                <ErrorState message={loadError} onRetry={reload} />
            ) : !requests ? (
                <LoadingState label="Loading your requests..." />
            ) : (
                <div className="advisor-home-sections">
                    <section className="card advisor-home-card" aria-labelledby="advisor-pending-heading">
                        <h2 id="advisor-pending-heading">Waiting for your decision ({pending.length})</h2>
                        {pending.length === 0 ? (
                            <EmptyState icon={CheckCircle2} title="You're all caught up" description="New override requests from your students appear here." />
                        ) : (
                            <ul className="advisor-home-requests">
                                {pending.map((request) => (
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
                    </section>

                    <section className="card extra-hours-work" aria-labelledby="advisor-work-heading">
                        <h2 id="advisor-work-heading">Your work</h2>
                        <ExtraHoursDashboard />
                    </section>

                    {notifications.length > 0 && (
                        <section className="card advisor-home-card" aria-labelledby="advisor-notifications-heading">
                            <div className="advisor-home-card-head">
                                <h2 id="advisor-notifications-heading">Recent notifications</h2>
                                <Link to="/notifications">View all</Link>
                            </div>
                            <ul className="advisor-home-notifications">
                                {notifications.map((item) => (
                                    <li key={item._id}>
                                        <div className="advisor-home-request-head">
                                            <strong>{item.title}</strong>
                                            <small>{formatDateTime(item.createdAt)}</small>
                                        </div>
                                        <p>{item.message}</p>
                                        {item.emailPreviewUrl && (
                                            <a className="advisor-home-email" href={item.emailPreviewUrl} target="_blank" rel="noopener noreferrer">
                                                View the email <ExternalLink size={13} aria-hidden="true" />
                                            </a>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    <section className="card advisor-home-card" aria-labelledby="advisor-resolved-heading">
                        <h2 id="advisor-resolved-heading">Decided requests</h2>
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
                    </section>
                </div>
            )}
        </div>
    );
}
