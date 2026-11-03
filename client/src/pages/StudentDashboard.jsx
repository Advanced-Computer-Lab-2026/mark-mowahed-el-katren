import { useState, useEffect } from "react";
import { AlertCircle, Clock, Calendar as CalendarIcon, Download, Printer, X } from "lucide-react";
import { API_BASE_URL } from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import "./StudentDashboard.css";
import GucCalendar from "../components/GucCalendar.jsx";
import { downloadScheduleCsv, printSchedule } from "../utils/scheduleExport.js";
import ExtraHoursActionNotice from "../components/ExtraHoursActionNotice.jsx";

const days = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const timeSlots = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];

export default function StudentDashboard() {
    const { token, user } = useAuth();
    const [schedule, setSchedule] = useState([]);
    const [scheduleStatus, setScheduleStatus] = useState(null);
    const [scheduleTerm, setScheduleTerm] = useState(null);
    const [myOverrides, setMyOverrides] = useState([]);
    const [totalCredits, setTotalCredits] = useState(0);
    const [myCourses, setMyCourses] = useState([]);
    const [swapOptions, setSwapOptions] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    // Modals state
    const [showOverrideModal, setShowOverrideModal] = useState(false);
    const [overrideForm, setOverrideForm] = useState({ courseId: "", academicTermId: "", type: "capacity", reason: "" });
    const [selectedCourseDetails, setSelectedCourseDetails] = useState(null);
    const [showSwapModal, setShowSwapModal] = useState(false);

    const fetchData = async (authToken) => {
        setLoading(true); setError(null);
        try {
            // Fetch Schedule
            const schedRes = await fetch(`${API_BASE_URL}/schedules/me`, { headers: { Authorization: `Bearer ${authToken}` } });
            if (schedRes.ok) {
                const schedData = await schedRes.json();
                setScheduleStatus(schedData.schedule.status);
                setScheduleTerm(schedData.schedule.academicTerm);
                setSchedule(schedData.schedule.sessions.map((session, index) => ({
                    id: index,
                    offeringId: session.offeringId,
                    course: session.courseCode,
                    title: session.courseName,
                    type: session.type.charAt(0).toUpperCase() + session.type.slice(1),
                    day: session.day,
                    start: session.startTime,
                    end: session.endTime,
                    location: session.room,
                    conflict: session.conflict || false
                })));
                if (schedData.schedule.academicTerm) {
                    const termId = typeof schedData.schedule.academicTerm === 'object' ? schedData.schedule.academicTerm._id : schedData.schedule.academicTerm;
                    setOverrideForm(prev => ({ ...prev, academicTermId: termId }));
                }
            }

            // Fetch Courses (Req 32)
            const coursesRes = await fetch(`${API_BASE_URL}/schedules/me/courses`, { headers: { Authorization: `Bearer ${authToken}` } });
            if (coursesRes.ok) {
                const coursesData = await coursesRes.json();
                setTotalCredits(coursesData.totalCreditHours || 0);
                setMyCourses(coursesData.courses || []);
                if (coursesData.courses && coursesData.courses.length > 0) {
                    setOverrideForm(prev => ({ ...prev, courseId: coursesData.courses[0].courseId }));
                }
            }

            // Fetch Overrides
            const overRes = await fetch(`${API_BASE_URL}/overrides/me`, { headers: { Authorization: `Bearer ${authToken}` } });
            if (overRes.ok) {
                const overData = await overRes.json();
                setMyOverrides(overData.overrides || []);
            }
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (token) fetchData(token);
    }, [token]);

    const handleCourseClick = async (offeringId) => {
        if (!offeringId) return;
        try {
            const res = await fetch(`${API_BASE_URL}/schedules/me/courses/${offeringId}`, { headers: { Authorization: `Bearer ${token}` } });
            if (res.ok) {
                const data = await res.json();
                setSelectedCourseDetails(data);
            }
        } catch (err) {
            alert("Failed to load details: " + err.message);
        }
    };

    const fetchSwapOptions = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/schedules/me/swap-options`, { headers: { Authorization: `Bearer ${token}` } });
            if (res.ok) {
                const data = await res.json();
                setSwapOptions(data.options || []);
                setShowSwapModal(true);
            } else {
                const errData = await res.json();
                alert(errData.message || "Failed to load swap options");
            }
        } catch (err) {
            alert(err.message);
        }
    };

    const submitOverride = async (e) => {
        e.preventDefault();
        try {
            const res = await fetch(`${API_BASE_URL}/overrides`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify(overrideForm)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || "Failed to submit override");
            alert("Override submitted successfully!");
            setShowOverrideModal(false);
            fetchData(token); // Refresh the list
        } catch (err) {
            alert(err.message);
        }
    };

    const downloadPdf = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/schedules/me/pdf`, { headers: { Authorization: `Bearer ${token}` } });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.message || "Failed to download schedule");
            }
            const url = URL.createObjectURL(await res.blob());
            const link = document.createElement("a");
            link.href = url;
            link.download = "my-schedule.pdf";
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch (err) {
            alert(err.message);
        }
    };

    const conflicts = schedule.filter(c => c.conflict);

    return (
        <>
        {user.permissionRole === "advising_student" && <ExtraHoursActionNotice />}
        <div className="dashboard-grid">
            <div className="calendar-section card">
                <div className="section-header">
                    <h3>Weekly Schedule</h3>
                    <div className="calendar-actions" style={{ display: 'flex', gap: '10px' }}>
                        {scheduleStatus === "processed" && schedule.length > 0 && (
                            <>
                                <button className="btn btn-outline-primary" onClick={() => printSchedule({ sessions: schedule, student: user, term: scheduleTerm })}>
                                    <Printer size={16} /> Print
                                </button>
                                <button className="btn btn-outline-primary" onClick={downloadPdf}>
                                    <Download size={16} /> Download PDF
                                </button>
                                <button className="btn btn-outline-primary" onClick={() => downloadScheduleCsv({ sessions: schedule, term: scheduleTerm })}>
                                    <Download size={16} /> Download CSV
                                </button>
                            </>
                        )}
                        <button className="btn btn-primary" onClick={() => fetchData(token)}>
                            <CalendarIcon size={16} /> Refresh schedule
                        </button>
                    </div>
                </div>

                {error && <div style={{ color: 'var(--danger)', margin: '10px 0' }}>{error}</div>}
                {loading && <div style={{ margin: '10px 0' }}>Loading data...</div>}

                <GucCalendar
                    sessions={schedule}
                    onSessionClick={handleCourseClick}
                />
            </div>

            <div className="action-sidebar">
                <div className="stats-panel card">
                    <div className="panel-header">
                        <h4>Registration Status</h4>
                    </div>
                    <div className="panel-content">
                        <div className="stat-row" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                            <span className="muted">Total Credits</span>
                            <span className="font-medium">{totalCredits}</span>
                        </div>
                        <div className="registered-courses-list" style={{ marginBottom: '15px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                            <h5 style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '8px' }}>Registered Courses</h5>
                            {myCourses.length === 0 ? <p className="muted text-sm">No courses registered yet.</p> : null}
                            {myCourses.map(c => (
                                <div key={c.courseId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                                    <span>{c.courseCode}</span>
                                    <span className="muted">{c.creditHours} cr</span>
                                </div>
                            ))}
                        </div>
                        <button className="btn btn-outline-primary w-full" onClick={fetchSwapOptions}>
                            View Swap Options
                        </button>
                    </div>
                </div>

                {conflicts.length > 0 && (
                    <div className="conflict-panel card border-danger mt-4">
                        <div className="panel-header warning-header">
                            <AlertCircle size={18} className="text-danger" />
                            <h4>Schedule Conflicts</h4>
                        </div>
                        <div className="panel-content">
                            <p className="text-sm muted mb-3">You have overlapping sessions. Please resolve them to finalize registration.</p>
                            <div className="conflict-list">
                                {conflicts.map(c => (
                                    <div key={c.id} className="conflict-item">
                                        <div className="course-name">{c.course} ({c.type})</div>
                                        <div className="course-time">{c.day.substring(0, 3)} {c.start}-{c.end}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                <div className="stats-panel card mt-4">
                    <div className="panel-header">
                        <h4>My Overrides</h4>
                        <button className="btn btn-sm btn-primary" onClick={() => setShowOverrideModal(true)}>+ Request</button>
                    </div>
                    <div className="panel-content">
                        {myOverrides.length === 0 ? <p className="muted text-sm">No pending overrides.</p> : null}
                        {myOverrides.map(ovr => (
                            <div key={ovr._id} className="override-item" style={{ marginBottom: '10px', paddingBottom: '10px', borderBottom: '1px solid var(--border-subtle)' }}>
                                <div className="override-title" style={{ fontWeight: 500 }}>{ovr.course?.canonicalCode}</div>
                                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{ovr.type} override</div>
                                <span className={`badge ${ovr.status === 'approved' ? 'badge-success' : ovr.status === 'rejected' ? 'badge-danger' : 'badge-warning'}`}>
                                    {ovr.status}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Course Details Modal (Req 33) */}
            {selectedCourseDetails && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'var(--overlay)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div className="card" style={{ width: '450px', backgroundColor: 'var(--bg-surface)', padding: '20px' }}>
                        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px' }}>
                            <h3>{selectedCourseDetails.course?.courseCode} - {selectedCourseDetails.course?.courseName}</h3>
                            <button onClick={() => setSelectedCourseDetails(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
                        </div>
                        <p><strong>Credits:</strong> {selectedCourseDetails.course?.creditHours}</p>

                        <div style={{ marginTop: '15px' }}>
                            {selectedCourseDetails.lectures?.map((lecture, i) => (
                                <div key={`lec-${i}`} style={{ marginBottom: '10px' }}>
                                    <strong>Lecture:</strong> {lecture.day} {lecture.startTime}-{lecture.endTime} in {lecture.room} {lecture.isBiweekly ? '(Bi-weekly)' : ''}
                                </div>
                            ))}
                            {selectedCourseDetails.tutorials?.map((tutorial, i) => (
                                <div key={`tut-${i}`} style={{ marginBottom: '10px' }}>
                                    <strong>Tutorial:</strong> {tutorial.day} {tutorial.startTime}-{tutorial.endTime} in {tutorial.room} {tutorial.isBiweekly ? '(Bi-weekly)' : ''}
                                </div>
                            ))}
                            {selectedCourseDetails.labs?.map((lab, i) => (
                                <div key={`lab-${i}`} style={{ marginBottom: '10px' }}>
                                    <strong>Lab:</strong> {lab.day} {lab.startTime}-{lab.endTime} in {lab.room} {lab.isBiweekly ? '(Bi-weekly)' : ''}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Override Request Modal */}
            {showOverrideModal && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'var(--overlay)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div className="card" style={{ width: '400px', backgroundColor: 'var(--bg-surface)' }}>
                        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <h3>Request Override</h3>
                            <button onClick={() => setShowOverrideModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
                        </div>
                        <form onSubmit={submitOverride} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '5px' }}>Course</label>
                                <select className="form-control" value={overrideForm.courseId} onChange={e => setOverrideForm({ ...overrideForm, courseId: e.target.value })} style={{ width: '100%', padding: '8px', border: '1px solid var(--border-strong)', borderRadius: '4px' }}>
                                    {myCourses.map(course => (
                                        <option key={course.courseId} value={course.courseId}>
                                            {course.courseCode} - {course.courseName}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {/* Academic Term ID is securely managed in the background, no need to show it here. */}
                            <div>
                                <label style={{ display: 'block', marginBottom: '5px' }}>Override Type</label>
                                <select className="form-control" value={overrideForm.type} onChange={e => setOverrideForm({ ...overrideForm, type: e.target.value })} style={{ width: '100%', padding: '8px', border: '1px solid var(--border-strong)', borderRadius: '4px' }}>
                                    <option value="capacity">Capacity</option>
                                    <option value="prerequisite">Prerequisite</option>
                                    <option value="time_conflict">Time Conflict</option>
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '5px' }}>Reason / Justification</label>
                                <textarea required className="form-control" rows={3} value={overrideForm.reason} onChange={e => setOverrideForm({ ...overrideForm, reason: e.target.value })} placeholder="Why do you need this?" style={{ width: '100%', padding: '8px', border: '1px solid var(--border-strong)', borderRadius: '4px' }} />
                            </div>
                            <button type="submit" className="btn btn-primary w-full">Submit Request</button>
                        </form>
                    </div>
                </div>
            )}

            {/* Swap Options Modal (Req 34) */}
            {showSwapModal && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'var(--overlay)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div className="card" style={{ width: '600px', maxHeight: '80vh', overflowY: 'auto', backgroundColor: 'var(--bg-surface)' }}>
                        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', padding: '20px', borderBottom: '1px solid var(--border-subtle)' }}>
                            <h3>Eligible Swap Groups</h3>
                            <button onClick={() => setShowSwapModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
                        </div>
                        <div style={{ padding: '20px' }}>
                            {swapOptions.length === 0 ? (
                                <p>No eligible groups available for swap.</p>
                            ) : (
                                swapOptions.map(option => (
                                    <div key={option.scheduleGroupId} style={{ border: '1px solid var(--border-strong)', borderRadius: '8px', padding: '15px', marginBottom: '15px' }}>
                                        <h4>Group {option.groupNumber} ({option.major} - Sem {option.semester})</h4>
                                        <p className="text-sm muted">ID: {option.scheduleGroupId}</p>
                                        <div style={{ marginTop: '10px' }}>
                                            {option.sessions.map((sess, idx) => (
                                                <div key={idx} style={{ fontSize: '12px', padding: '5px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                                                    <strong>{sess.courseCode}</strong> ({sess.type}): {sess.day} {sess.startTime}-{sess.endTime}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

        </div>
        </>
    );
}
