import { useCallback, useEffect, useState } from "react";
import { ExternalLink, History, RotateCcw, Search, UserCheck, Users } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useConfirm } from "../components/ui";
import SectionTabs from "../components/patterns/SectionTabs.jsx";
import "./AdminPages.css";
import "./AdvisorPages.css";

const ADVISOR_TABS = [
    { to: "/coordinator/advisors", label: "Manage advisors" },
    { to: "/coordinator/advisor-assignments", label: "Assign to students" },
];

function requestError(error, fallback) {
    if (!error.response) return "We could not reach the server. Please try again.";
    return error.response.data?.message || fallback;
}

function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function initials(name) {
    return name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
}

function matchesSearch(student, search) {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [student.fullName, student.email, student.studentId].some((value) => value?.toLowerCase().includes(term));
}

/**
 * Req 14: the coordinator selects an advising student and assigns them an
 * advisor, or reassigns them to another one. Reassignment keeps the student's
 * schedule, requests, plans and advisor history; the history is shown here.
 */
export default function AssignAdvisorsPage() {
    const confirm = useConfirm();
    const [students, setStudents] = useState([]);
    const [advisors, setAdvisors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [search, setSearch] = useState("");
    const [selectedId, setSelectedId] = useState("");
    const [advisorId, setAdvisorId] = useState("");
    const [saving, setSaving] = useState(false);
    const [result, setResult] = useState(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setLoadError("");
        try {
            const [studentsResponse, advisorsResponse] = await Promise.all([
                axiosClient.get("/students/advising"),
                axiosClient.get("/advisors"),
            ]);
            setStudents(studentsResponse.data.students || []);
            setAdvisors(advisorsResponse.data.advisors || []);
        } catch (error) {
            setLoadError(requestError(error, "We could not load advising students."));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const selected = students.find((student) => student._id === selectedId) || null;
    const eligibleAdvisors = advisors.filter(
        (advisor) => advisor.inAdvisingSystem && advisor.isActive && advisor._id !== selected?.advisor?._id
    );
    const visibleStudents = students.filter((student) => matchesSearch(student, search));
    const unassignedCount = students.filter((student) => !student.advisor).length;

    function selectStudent(id) {
        setSelectedId(id);
        setAdvisorId("");
        setResult(null);
    }

    async function submitAssignment(event) {
        event.preventDefault();
        const advisor = advisors.find((item) => item._id === advisorId);

        if (selected.advisor) {
            const confirmed = await confirm({
                title: `Reassign ${selected.fullName}?`,
                message: `${selected.fullName} moves from ${selected.advisor.fullName} to ${advisor.fullName}. Their schedule, requests, plans and advisor history are kept.`,
                confirmLabel: "Reassign student",
            });
            if (!confirmed) return;
        }

        setSaving(true);
        setResult(null);
        try {
            const { data } = await axiosClient.put(`/students/${selected._id}/advisor`, { advisorId });
            setStudents((current) => current.map((student) => (student._id === data.student._id ? data.student : student)));
            setAdvisorId("");
            setResult({
                type: data.emailSent === false || data.studentEmailSent === false ? "warning" : "success",
                message: data.message,
                advisorPreviewUrl: data.emailPreviewUrl || null,
                studentPreviewUrl: data.studentEmailPreviewUrl || null,
            });
        } catch (error) {
            setResult({ type: "error", message: requestError(error, "We could not assign this advisor.") });
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="admin-page">
            <SectionTabs label="Advisors" items={ADVISOR_TABS} />
            <div className="page-title-row">
                <div>
                    <span className="eyebrow">Advising system</span>
                    <h1>Assign advisors</h1>
                    <p>Assign an advisor to an advising student, or reassign them. Their schedule, requests, plans and advisor history are kept.</p>
                </div>
                <button className="btn btn-outline-primary" type="button" onClick={loadData} disabled={loading}>
                    <RotateCcw size={16} /> Refresh
                </button>
            </div>

            {loadError && <div className="alert alert-error" role="alert">{loadError}</div>}

            <div className="admin-columns admin-catalog-columns">
                <section className="card admin-panel catalog-list-panel">
                    <div className="admin-panel-heading">
                        <div>
                            <h2>Advising students</h2>
                            <p>{students.length} students · {unassignedCount} without an advisor</p>
                        </div>
                    </div>

                    <label className="catalog-search advisor-search">
                        <Search size={16} />
                        <span className="sr-only">Search advising students</span>
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search by name, student ID or email"
                        />
                    </label>

                    {loading ? (
                        <div className="state" role="status">Loading advising students…</div>
                    ) : visibleStudents.length === 0 ? (
                        <div className="admin-empty">
                            <Users size={24} />
                            <strong>No matching students</strong>
                            <span>Try a different name, student ID or email.</span>
                        </div>
                    ) : (
                        <div className="admin-table-wrap">
                            <table className="table admin-table">
                                <thead>
                                    <tr>
                                        <th>Student</th>
                                        <th>Semester</th>
                                        <th>Advisor</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visibleStudents.map((student) => (
                                        <tr key={student._id} className={student._id === selectedId ? "selected-row" : ""}>
                                            <td>
                                                <button className="row-select-button" type="button" onClick={() => selectStudent(student._id)}>
                                                    <strong>{student.fullName}</strong>
                                                    <span>{student.studentId} · {student.email}</span>
                                                </button>
                                                {!student.isActive && <span className="badge badge-danger-soft">Deactivated</span>}
                                            </td>
                                            <td>
                                                {student.currentSemester}
                                                {student.major ? ` · ${student.major}` : ""}
                                            </td>
                                            <td>
                                                {student.advisor
                                                    ? student.advisor.fullName
                                                    : <span className="badge badge-warning">No advisor</span>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                <section className="card admin-panel catalog-detail-panel">
                    {!selected ? (
                        <div className="admin-empty catalog-empty">
                            <UserCheck size={24} />
                            <strong>Select an advising student</strong>
                            <span>Choose a student from the list to assign or change their advisor.</span>
                        </div>
                    ) : (
                        <>
                            <div className="admin-panel-heading">
                                <div>
                                    <span className="eyebrow">Advising student</span>
                                    <h2>{selected.fullName}</h2>
                                    <p>
                                        {selected.studentId} · Semester {selected.currentSemester}
                                        {selected.major ? ` · ${selected.major}` : " · No major yet"}
                                    </p>
                                </div>
                            </div>

                            <div className="admin-form">
                                <div>
                                    <div className="panel-section-title">Current advisor</div>
                                    {selected.advisor ? (
                                        <div className="person-card">
                                            <span className="person-avatar" aria-hidden="true">{initials(selected.advisor.fullName)}</span>
                                            <div className="person-copy">
                                                <strong>{selected.advisor.fullName}</strong>
                                                <span>{selected.advisor.email}</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <span className="badge badge-warning">No advisor assigned yet</span>
                                    )}
                                </div>

                                <form className="admin-form" onSubmit={submitAssignment}>
                                    <div className="form-field">
                                        <label htmlFor="advisor-select">{selected.advisor ? "New advisor" : "Advisor"}</label>
                                        <select id="advisor-select" value={advisorId} onChange={(event) => setAdvisorId(event.target.value)}>
                                            <option value="">Choose an advisor…</option>
                                            {eligibleAdvisors.map((advisor) => (
                                                <option key={advisor._id} value={advisor._id}>
                                                    {advisor.fullName} ({advisor.email})
                                                </option>
                                            ))}
                                        </select>
                                        {eligibleAdvisors.length === 0 && (
                                            <span className="field-hint">No other advisors are in the advising system. Add one from Manage advisors.</span>
                                        )}
                                    </div>

                                    {result && (
                                        <div className={`alert alert-${result.type}`} role={result.type === "error" ? "alert" : "status"}>
                                            <div>{result.message}</div>
                                            {(result.advisorPreviewUrl || result.studentPreviewUrl) && (
                                                <div style={{ marginTop: "10px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
                                                    {result.advisorPreviewUrl && (
                                                        <a
                                                            href={result.advisorPreviewUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="btn btn-sm btn-outline-primary"
                                                            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}
                                                        >
                                                            <ExternalLink size={14} /> View Advisor Email ↗
                                                        </a>
                                                    )}
                                                    {result.studentPreviewUrl && (
                                                        <a
                                                            href={result.studentPreviewUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="btn btn-sm btn-outline-primary"
                                                            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}
                                                        >
                                                            <ExternalLink size={14} /> View Student Email ↗
                                                        </a>
                                                    )}
                                                    <span className="muted" style={{ fontSize: "12px" }}>Captured in test inbox</span>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <div className="admin-form-actions">
                                        <button className="btn btn-primary" type="submit" disabled={!advisorId || saving}>
                                            <UserCheck size={16} />
                                            {saving ? "Saving…" : selected.advisor ? "Reassign advisor" : "Assign advisor"}
                                        </button>
                                    </div>
                                </form>

                                <div>
                                    <div className="panel-section-title"><History size={12} /> Advisor history</div>
                                    {selected.advisorHistory.length === 0 ? (
                                        <span className="field-hint">No advisor has been assigned yet.</span>
                                    ) : (
                                        <ul className="advisor-history">
                                            {[...selected.advisorHistory].reverse().map((entry) => (
                                                <li key={`${entry.advisor?._id}-${entry.assignedAt}`} className={entry.unassignedAt ? "" : "current"}>
                                                    <strong>{entry.advisor?.fullName || "Unknown advisor"}</strong>
                                                    <span>
                                                        Assigned {formatDate(entry.assignedAt)}
                                                        {entry.assignedBy ? ` by ${entry.assignedBy.fullName}` : ""}
                                                    </span>
                                                    {entry.unassignedAt
                                                        ? <span>Until {formatDate(entry.unassignedAt)}</span>
                                                        : <span className="badge badge-success">Current advisor</span>}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </section>
            </div>
        </div>
    );
}
