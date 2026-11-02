import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Search, Calendar, UserRound } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import axiosClient from "../api/axiosClient.js";
import "./StaffStudentSchedulePage.css";
import GucCalendar from "../components/GucCalendar.jsx";
import { ConfirmDialog } from "../components/Dialog.jsx";

export default function StaffStudentSchedulePage() {
    const { studentId } = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const location = useLocation();
    const academicTermId = searchParams.get("academicTermId") || "";
    const { user } = useAuth();
    const isAdvisor = user.permissionRole === "advisor";
    const detailBase = isAdvisor ? "/advising-students" : "/students";
    const query = searchParams.get("q") || "";
    const [students, setStudents] = useState([]);
    const [student, setStudent] = useState(null);
    const [scheduleData, setScheduleData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [pendingRemoval, setPendingRemoval] = useState(null);
    const [removing, setRemoving] = useState(false);
    const viewKey = `${studentId || ""}:${academicTermId}`;
    const currentView = useRef(viewKey);
    currentView.current = viewKey;

    useEffect(() => {
        let cancelled = false;
        async function load() {
            setLoading(true);
            setError("");
            setSuccess("");
            setPendingRemoval(null);
            setRemoving(false);
            setStudent(null);
            setScheduleData(null);
            try {
                if (studentId) {
                    const studentRes = await axiosClient.get(`${detailBase}/${studentId}`);
                    if (!cancelled) setStudent(studentRes.data.student);
                    
                    const scheduleRes = await axiosClient.get(`/schedules/students/${studentId}`, {
                        params: academicTermId ? { academicTermId } : {},
                    });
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
                    if (requestError.response?.status === 404 && /no schedule/i.test(requestError.response?.data?.message || "")) {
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
    }, [detailBase, isAdvisor, query, studentId, academicTermId]);

    async function removeCourse() {
        if (!pendingRemoval || removing) return;
        const operationView = viewKey;
        const termId = scheduleData.academicTerm._id;
        setRemoving(true);
        setError("");
        setSuccess("");
        try {
            const { data } = await axiosClient.delete(
                `/schedules/advising/${studentId}/courses/${pendingRemoval.offeringId}`,
                { params: { academicTermId: termId, version: scheduleData.version } }
            );
            if (currentView.current !== operationView) return;
            setScheduleData(data.schedule);
            setSuccess(data.message);
            setPendingRemoval(null);
        } catch (requestError) {
            if (currentView.current !== operationView) return;
            setError(requestError.response?.data?.message || "Could not remove the course. Reload the schedule before retrying.");
            setPendingRemoval(null);
            // A stale draft or changed mandatory decision must not leave active
            // controls based on the old response. Reload the same term.
            try {
                const { data } = await axiosClient.get(`/schedules/students/${studentId}`, {
                    params: { academicTermId: termId },
                });
                if (currentView.current === operationView) setScheduleData(data.schedule);
            } catch {
                if (currentView.current === operationView) setScheduleData(null);
            }
        } finally {
            if (currentView.current === operationView) setRemoving(false);
        }
    }

    async function searchStudents(event) {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get("q");
        setSearchParams(typeof value === "string" && value.trim() ? { q: value.trim() } : {});
    }

    if (studentId) {
        return (
            <section className="staff-schedule-page">
                <Link className="staff-back-link" to={`/staff/student-schedules${location.state?.from ? `?${location.state.from}` : ""}`}><ArrowLeft size={16} /> Back to students</Link>
                {error && <div className="staff-schedule-message staff-schedule-error" role="alert">{error}</div>}
                {success && <div className="staff-schedule-message staff-schedule-success" role="status">{success}</div>}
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
                            <section className="staff-draft-courses" aria-labelledby="draft-courses-heading">
                                {isAdvisor && scheduleData.canEditDraft && <Link className="btn btn-outline-primary" to={`/advisor/extra-hours/new?studentId=${studentId}&academicTermId=${scheduleData.academicTerm._id}`}>Request extra hours</Link>}
                                <h2 id="draft-courses-heading">Courses · {scheduleData.totalCreditHours ?? 0} credit hours</h2>
                                {scheduleData.canEditDraft && <p className="muted">Remove non-mandatory courses from this draft. Mandatory courses require an approved removal request.</p>}
                                {scheduleData.scheduleType === "advising" && !scheduleData.canEditDraft && <p className="muted">Course removal is available to the assigned advisor or coordinator while the schedule is a draft.</p>}
                                {scheduleData.courses?.length ? <div className="staff-draft-table-wrap">
                                    <table className="table">
                                        <thead><tr><th scope="col">Course</th><th scope="col">Hours</th><th scope="col">Type</th><th scope="col">Action</th></tr></thead>
                                        <tbody>{scheduleData.courses.map((course) => <tr key={course.offeringId}>
                                            <td><strong>{course.courseCode}</strong><br />{course.courseName}</td>
                                            <td>{course.creditHours}</td>
                                            <td><span className="badge">{course.isMandatory ? "Mandatory" : "Non-mandatory"}</span></td>
                                            <td>{course.canRemove ? <button type="button" className="btn staff-draft-remove" disabled={removing || Boolean(pendingRemoval)} onClick={() => { setPendingRemoval(course); setSuccess(""); }}>Remove from draft</button>
                                                : <span className="muted">{course.isMandatory ? "Formal removal approval required" : "View only"}</span>}</td>
                                        </tr>)}</tbody>
                                    </table>
                                </div> : <p className="muted">No courses in this schedule.</p>}
                                <ConfirmDialog open={Boolean(pendingRemoval)} title="Remove course from draft?" confirmLabel="Confirm removal" busy={removing} onClose={() => setPendingRemoval(null)} onConfirm={removeCourse}>
                                    <p>Remove <strong>{pendingRemoval?.courseCode} — {pendingRemoval?.courseName}</strong> from this term’s draft? Other courses will stay in place.</p>
                                </ConfirmDialog>
                            </section>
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
                        <Link className="staff-student-row" key={row._id} to={`/staff/student-schedules/${row._id}`} state={{ from: searchParams.toString() }}>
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
