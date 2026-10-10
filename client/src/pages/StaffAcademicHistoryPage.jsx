import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Search, UserRound } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import axiosClient from "../api/axiosClient.js";
import AcademicHistoryView from "./AcademicHistoryView.jsx";
import { downloadTranscript } from "./AcademicHistoryPage.jsx";
import "./AcademicHistory.css";

export default function StaffAcademicHistoryPage() {
    const { studentId } = useParams();
    const { user } = useAuth();
    const isAdvisor = user.permissionRole === "advisor";
    const [query, setQuery] = useState("");
    const [students, setStudents] = useState([]);
    const [academicYear, setAcademicYear] = useState("");
    const [history, setHistory] = useState(null);
    const [loading, setLoading] = useState(true);
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        setAcademicYear("");
    }, [studentId]);

    useEffect(() => {
        let cancelled = false;

        async function load() {
            setLoading(true);
            setError("");
            setHistory(null);
            try {
                if (studentId) {
                    const { data } = await axiosClient.get(`/academic-history/students/${studentId}`, {
                        params: academicYear ? { academicYear } : {},
                    });
                    if (!cancelled) setHistory(data.academicHistory);
                } else {
                    const endpoint = isAdvisor ? "/advising-students" : "/students";
                    const params = isAdvisor
                        ? (query.trim() ? { q: query.trim() } : {})
                        : { studentType: "advising", ...(query.trim() ? { q: query.trim() } : {}) };
                    const { data } = await axiosClient.get(endpoint, { params });
                    if (!cancelled) setStudents(data.students);
                }
            } catch (requestError) {
                if (!cancelled) setError(requestError.response?.data?.message || "Could not load academic history.");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        load();
        return () => {
            cancelled = true;
        };
    }, [academicYear, isAdvisor, query, studentId]);

    async function searchStudents(event) {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get("q");
        setQuery(typeof value === "string" ? value.trim() : "");
    }

    async function handleDownload() {
        if (!history) return;
        setDownloading(true);
        setError("");
        const id = history.student.studentId || studentId;
        const suffix = academicYear ? `-${academicYear.replace("/", "-")}` : "";
        try {
            await downloadTranscript(
                `/academic-history/students/${studentId}/pdf`,
                academicYear,
                `transcript-${id}${suffix}.pdf`
            );
        } catch {
            setError("Could not download the transcript.");
        } finally {
            setDownloading(false);
        }
    }

    if (studentId) {
        const student = history?.student;
        return (
            <section className="academic-history-page">
                <Link className="academic-history-back" to="/staff/academic-history"><ArrowLeft size={16} /> Back to advising students</Link>
                {error && <div className="academic-history-message academic-history-error" role="alert">{error}</div>}
                {loading ? <div className="state" role="status">Loading academic history…</div> : history && (
                    <>
                        <header className="academic-history-heading">
                            <div>
                                <span className="academic-history-eyebrow">Academic history</span>
                                <h1>{student.fullName}</h1>
                                <p>{[student.studentId, student.email, student.major || "Major undeclared"].filter(Boolean).join(" · ")}</p>
                            </div>
                            <span className="badge badge-accent">Semester {student.currentSemester}</span>
                        </header>
                        <AcademicHistoryView
                            history={history}
                            academicYear={academicYear}
                            onAcademicYearChange={setAcademicYear}
                            onDownload={handleDownload}
                            downloading={downloading}
                            showCandidates
                        />
                    </>
                )}
            </section>
        );
    }

    return (
        <section className="academic-history-page">
            <header className="academic-history-heading">
                <div>
                    <span className="academic-history-eyebrow">Advising</span>
                    <h1>Academic history</h1>
                    <p>Open an advising student to review their transcript and mandatory course candidates.</p>
                </div>
            </header>
            <form className="academic-history-search" onSubmit={searchStudents}>
                <label htmlFor="academic-history-query">Search by name, student ID or email</label>
                <div>
                    <input id="academic-history-query" name="q" type="search" defaultValue={query} maxLength={100} placeholder="Search advising students" />
                    <button className="btn btn-primary" type="submit"><Search size={16} /> Search</button>
                </div>
            </form>
            {error && <div className="academic-history-message academic-history-error" role="alert">{error}</div>}
            {loading ? <div className="state" role="status">Loading advising students…</div> : students.length === 0 ? (
                <div className="card academic-history-list-empty"><UserRound size={22} /><p>No advising students matched your search.</p></div>
            ) : (
                <div className="card academic-history-list">
                    {students.map((row) => (
                        <Link className="academic-history-row" key={row._id} to={`/staff/academic-history/${row._id}`}>
                            <span className="academic-history-avatar" aria-hidden="true">{row.fullName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
                            <span className="academic-history-copy"><strong>{row.fullName}</strong><small>{[row.studentId, row.email].filter(Boolean).join(" · ")}</small></span>
                            <span className="badge">{row.major || "Undeclared"} · Sem {row.currentSemester}</span>
                        </Link>
                    ))}
                </div>
            )}
        </section>
    );
}
