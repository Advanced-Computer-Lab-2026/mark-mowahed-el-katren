import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Search, UserRound } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import axiosClient from "../api/axiosClient.js";
import "./StaffPreferencesPage.css";

function formatDate(value) {
    if (!value) return "Not recorded";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Not recorded" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function preferenceDescription(preference) {
    if (preference.type === "preferred_group") return `Group ${preference.groupNumber}`;
    if (["preferred_time_range", "avoided_time_range"].includes(preference.type)) {
        return `${preference.day} · ${preference.startTime}–${preference.endTime}`;
    }
    return preference.day || "No day specified";
}

function preferenceLabel(type) {
    return type.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function StaffPreferencesPage() {
    const { studentId } = useParams();
    const { user } = useAuth();
    const isAdvisor = user.permissionRole === "advisor";
    const detailBase = isAdvisor ? "/advising-students" : "/students";
    const [query, setQuery] = useState("");
    const [students, setStudents] = useState([]);
    const [student, setStudent] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        async function load() {
            setLoading(true);
            setError("");
            setStudent(null);
            try {
                if (studentId) {
                    const { data } = await axiosClient.get(`${detailBase}/${studentId}`);
                    if (!cancelled) setStudent(data.student);
                } else {
                    const endpoint = isAdvisor ? "/advising-students" : "/students";
                    const params = isAdvisor
                        ? (query.trim() ? { q: query.trim() } : {})
                        : { studentType: "advising", ...(query.trim() ? { q: query.trim() } : {}) };
                    const { data } = await axiosClient.get(endpoint, { params });
                    if (!cancelled) setStudents(data.students);
                }
            } catch (requestError) {
                if (!cancelled) setError(requestError.response?.data?.message || "Could not load student information.");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        load();
        return () => { cancelled = true; };
    }, [detailBase, isAdvisor, query, studentId]);

    async function searchStudents(event) {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get("q");
        setQuery(typeof value === "string" ? value.trim() : "");
    }

    if (studentId) {
        const preferences = student?.schedulingPreferences;
        return (
            <section className="staff-preferences-page">
                <Link className="staff-back-link" to="/staff/student-preferences"><ArrowLeft size={16} /> Back to advising students</Link>
                {error && <div className="staff-preferences-message staff-preferences-error" role="alert">{error}</div>}
                {loading ? <div className="state" role="status">Loading student details…</div> : student && <>
                    <header className="staff-preferences-heading">
                        <div>
                            <span className="staff-preferences-eyebrow">Submitted scheduling preferences</span>
                            <h1>{student.fullName}</h1>
                            <p>{[student.studentId, student.email, student.major || "Major undeclared"].filter(Boolean).join(" · ")}</p>
                        </div>
                        <span className="badge badge-accent">{student.workflowStatus || "Advising student"}</span>
                    </header>
                    <section className="card staff-preference-card">
                        <div className="staff-preference-card-heading">
                            <div><h2>Preferences</h2><p className="muted">Use these priorities as guidance when preparing the student’s schedule.</p></div>
                            {preferences && <span className="badge">{preferences.academicTerm?.academicYear} · {preferences.academicTerm?.season}</span>}
                        </div>
                        {!preferences ? (
                            <div className="staff-preferences-empty">
                                <UserRound size={22} />
                                <p>No preferences have been submitted for this student.</p>
                            </div>
                        ) : <>
                            {preferences.preferences.length === 0 ? <p className="staff-preferences-empty">The student submitted no ranked preferences.</p> : (
                                <ol className="staff-preference-list">
                                    {preferences.preferences.map((preference) => (
                                        <li key={`${preference.priority}-${preference.type}`}>
                                            <span className="staff-preference-rank">{preference.priority}</span>
                                            <span><strong>{preferenceLabel(preference.type)}</strong><small>{preferenceDescription(preference)}</small></span>
                                        </li>
                                    ))}
                                </ol>
                            )}
                            {preferences.note && <div className="staff-preference-note"><strong>Student note</strong><p>{preferences.note}</p></div>}
                            <div className="staff-preference-dates">
                                <span>Submitted {formatDate(preferences.submittedAt)}</span>
                                <span>Last updated {formatDate(preferences.updatedAt)}</span>
                            </div>
                        </>}
                    </section>
                </>}
            </section>
        );
    }

    return (
        <section className="staff-preferences-page">
            <header className="staff-preferences-heading">
                <div>
                    <span className="staff-preferences-eyebrow">Advising</span>
                    <h1>Student preferences</h1>
                    <p>Find an advising student to review their submitted schedule priorities.</p>
                </div>
            </header>
            <form className="staff-student-search" onSubmit={searchStudents}>
                <label htmlFor="staff-student-query">Search by name, student ID or email</label>
                <div><input id="staff-student-query" name="q" type="search" defaultValue={query} maxLength={100} placeholder="Search advising students" /><button className="btn btn-primary" type="submit"><Search size={16} /> Search</button></div>
            </form>
            {error && <div className="staff-preferences-message staff-preferences-error" role="alert">{error}</div>}
            {loading ? <div className="state" role="status">Loading advising students…</div> : students.length === 0 ? (
                <div className="card staff-preferences-empty"><UserRound size={22} /><p>No advising students matched your search.</p></div>
            ) : (
                <div className="card staff-student-list">
                    {students.map((row) => (
                        <Link className="staff-student-row" key={row._id} to={`/staff/student-preferences/${row._id}`}>
                            <span className="staff-student-avatar" aria-hidden="true">{row.fullName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
                            <span className="staff-student-copy"><strong>{row.fullName}</strong><small>{[row.studentId, row.email].filter(Boolean).join(" · ")}</small></span>
                            <span className="badge">{row.major || "Undeclared"} · Sem {row.currentSemester}</span>
                        </Link>
                    ))}
                </div>
            )}
        </section>
    );
}
