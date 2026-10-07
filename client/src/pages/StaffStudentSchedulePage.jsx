import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Search, Calendar, UserRound } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import axiosClient from "../api/axiosClient.js";
import "./StaffStudentSchedulePage.css";
import GucCalendar from "../components/GucCalendar.jsx";

const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const HOURS = Array.from({ length: 11 }, (_, i) => i + 8); // 8 to 18

export default function StaffStudentSchedulePage() {
    const { studentId } = useParams();
    const { user } = useAuth();
    const isAdvisor = user.permissionRole === "advisor";
    const detailBase = isAdvisor ? "/advising-students" : "/students";
    const [query, setQuery] = useState("");
    const [students, setStudents] = useState([]);
    const [student, setStudent] = useState(null);
    const [scheduleData, setScheduleData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        async function load() {
            setLoading(true);
            setError("");
            setStudent(null);
            setScheduleData(null);
            try {
                if (studentId) {
                    const studentRes = await axiosClient.get(`${detailBase}/${studentId}`);
                    if (!cancelled) setStudent(studentRes.data.student);
                    
                    const scheduleRes = await axiosClient.get(`/schedules/students/${studentId}`);
                    if (!cancelled) setScheduleData(scheduleRes.data.schedule);
                } else {
                    const endpoint = isAdvisor ? "/advising-students" : "/students";
                    const params = isAdvisor
                        ? (query.trim() ? { q: query.trim() } : {})
                        : { ...(query.trim() ? { q: query.trim() } : {}) };
                    const { data } = await axiosClient.get(endpoint, { params });
                    if (!cancelled) setStudents(data.students);
                }
            } catch (requestError) {
                if (!cancelled) {
                    // 404 is expected if they don't have a schedule
                    if (requestError.response?.status === 404 && requestError.response?.data?.message?.includes("No schedule")) {
                         setScheduleData({ empty: true });
                    } else {
                         setError(requestError.response?.data?.message || "Could not load information.");
                    }
                }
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
        return (
            <section className="staff-schedule-page">
                <Link className="staff-back-link" to="/staff/student-schedules"><ArrowLeft size={16} /> Back to students</Link>
                {error && <div className="staff-schedule-message staff-schedule-error" role="alert">{error}</div>}
                {loading ? <div className="state" role="status">Loading student details…</div> : student && <>
                    <header className="staff-schedule-heading">
                        <div>
                            <span className="staff-schedule-eyebrow">Student Schedule View</span>
                            <h1>{student.fullName}</h1>
                            <p>{[student.studentId, student.email, student.major || "Major undeclared"].filter(Boolean).join(" · ")}</p>
                        </div>
                        <span className="badge badge-accent">{student.workflowStatus || "Student"}</span>
                    </header>
                    
                    {scheduleData?.empty ? (
                         <div className="card staff-schedule-empty">
                            <Calendar size={22} />
                            <p>This student does not have a schedule yet (or it is a draft hidden from your view).</p>
                        </div>
                    ) : scheduleData && (
                        <section className="card staff-schedule-card">
                            <div className="staff-schedule-card-heading">
                                <div><h2>{scheduleData.academicTerm?.season} {scheduleData.academicTerm?.academicYear}</h2><p className="muted">Status: {scheduleData.status}</p></div>
                            </div>
                            
                            <GucCalendar sessions={scheduleData.sessions} />
                        </section>
                    )}
                </>}
            </section>
        );
    }

    return (
        <section className="staff-schedule-page">
            <header className="staff-schedule-heading">
                <div>
                    <span className="staff-schedule-eyebrow">Directory</span>
                    <h1>Student Schedules</h1>
                    <p>Find a student to view their current schedule.</p>
                </div>
            </header>
            <form className="staff-student-search" onSubmit={searchStudents}>
                <label htmlFor="staff-student-query">Search by name, student ID or email</label>
                <div><input id="staff-student-query" name="q" type="search" defaultValue={query} maxLength={100} placeholder="Search students" /><button className="btn btn-primary" type="submit"><Search size={16} /> Search</button></div>
            </form>
            {error && <div className="staff-schedule-message staff-schedule-error" role="alert">{error}</div>}
            {loading ? <div className="state" role="status">Loading students…</div> : students.length === 0 ? (
                <div className="card staff-schedule-empty"><UserRound size={22} /><p>No students matched your search.</p></div>
            ) : (
                <div className="card staff-student-list">
                    {students.map((row) => (
                        <Link className="staff-student-row" key={row._id} to={`/staff/student-schedules/${row._id}`}>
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
