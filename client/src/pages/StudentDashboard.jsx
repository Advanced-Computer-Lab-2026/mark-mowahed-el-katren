import { useState, useEffect } from "react";
import { AlertCircle, Clock, Calendar as CalendarIcon, Download, Printer } from "lucide-react";
import { API_BASE_URL } from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { Alert, Button, Dialog, EmptyState, FormField, PageHeader } from "../components/ui";
import "./StudentDashboard.css";
import GucCalendar from "../components/GucCalendar.jsx";
import { downloadScheduleCsv, printSchedule } from "../utils/scheduleExport.js";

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
    const [notice, setNotice] = useState(null);
    const [overrideError, setOverrideError] = useState(null);
    const [overrideSaving, setOverrideSaving] = useState(false);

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
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || "We could not load this course's details.");
            setError(null);
            setSelectedCourseDetails(data);
        } catch (err) {
            setError(err.message);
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
                const errData = await res.json().catch(() => ({}));
                setError(errData.message || "We could not load swap options.");
            }
        } catch (err) {
            setError(err.message);
        }
    };

    const submitOverride = async (e) => {
        e.preventDefault();
        setOverrideSaving(true);
        setOverrideError(null);
        setNotice(null);
        try {
            const res = await fetch(`${API_BASE_URL}/overrides`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify(overrideForm)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || "We could not submit this request.");
            setNotice("Override request submitted. Your advisor can now review it.");
            setShowOverrideModal(false);
            setOverrideForm((current) => ({ ...current, reason: "" }));
            fetchData(token); // Refresh the list
        } catch (err) {
            setOverrideError(err.message);
        } finally {
            setOverrideSaving(false);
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
            setError(err.message);
        }
    };

    const conflicts = schedule.filter(c => c.conflict);

    return (
        <div className="dashboard-grid">
            <div className="student-page-title">
                <PageHeader title="My schedule" />
                {notice && <Alert tone="success" onDismiss={() => setNotice(null)}>{notice}</Alert>}
                {error && <Alert tone="error" onDismiss={() => setError(null)}>{error}</Alert>}
            </div>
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
                            <span className="font-medium">{loading ? "-" : totalCredits}</span>
                        </div>
                        <div className="registered-courses-list" style={{ marginBottom: '15px', borderTop: '1px solid #eee', paddingTop: '10px' }}>
                            <h5 style={{ fontSize: '12px', color: '#666', textTransform: 'uppercase', marginBottom: '8px' }}>Registered Courses</h5>
                            {!loading && myCourses.length === 0 ? <p className="muted text-sm">No courses registered yet.</p> : null}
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
                        <Button className="btn-sm" variant="primary" onClick={() => { setOverrideError(null); setShowOverrideModal(true); }}>+ Request</Button>
                    </div>
                    <div className="panel-content">
                        {!loading && myOverrides.length === 0 ? <p className="muted text-sm">No override requests yet.</p> : null}
                        {myOverrides.map(ovr => (
                            <div key={ovr._id} className="override-item" style={{ marginBottom: '10px', paddingBottom: '10px', borderBottom: '1px solid #eee' }}>
                                <div className="override-title" style={{ fontWeight: 500 }}>{ovr.course?.canonicalCode}</div>
                                <div style={{ fontSize: '12px', color: '#666' }}>{ovr.type} override</div>
                                <span className={`badge ${ovr.status === 'approved' ? 'badge-success' : ovr.status === 'rejected' ? 'badge-danger' : 'badge-warning'}`}>
                                    {ovr.status}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            <Dialog
                open={Boolean(selectedCourseDetails)}
                onClose={() => setSelectedCourseDetails(null)}
                title={`${selectedCourseDetails?.course?.courseCode} - ${selectedCourseDetails?.course?.courseName}`}
            >
                <p><strong>Credits:</strong> {selectedCourseDetails?.course?.creditHours}</p>
                {selectedCourseDetails?.lectures?.map((session, i) => (
                    <p key={`lectures-${i}`}>
                        <strong>Lecture:</strong> {session.day} {session.startTime}-{session.endTime} in {session.room} {session.isBiweekly ? "(Bi-weekly)" : ""}
                    </p>
                ))}
                {selectedCourseDetails?.tutorials?.map((session, i) => (
                    <p key={`tutorials-${i}`}>
                        <strong>Tutorial:</strong> {session.day} {session.startTime}-{session.endTime} in {session.room} {session.isBiweekly ? "(Bi-weekly)" : ""}
                    </p>
                ))}
                {selectedCourseDetails?.labs?.map((session, i) => (
                    <p key={`labs-${i}`}>
                        <strong>Lab:</strong> {session.day} {session.startTime}-{session.endTime} in {session.room} {session.isBiweekly ? "(Bi-weekly)" : ""}
                    </p>
                ))}
            </Dialog>

            <Dialog
                open={showOverrideModal}
                onClose={() => setShowOverrideModal(false)}
                title="Request an override"
                busy={overrideSaving}
                footer={<>
                    <Button onClick={() => setShowOverrideModal(false)} disabled={overrideSaving}>Cancel</Button>
                    <Button variant="primary" type="submit" form="override-form" loading={overrideSaving}>Submit request</Button>
                </>}
            >
                <form id="override-form" className="override-form" onSubmit={submitOverride}>
                    {overrideError && <Alert tone="error">{overrideError}</Alert>}
                    <FormField label="Course" required>
                        <select value={overrideForm.courseId} onChange={e => setOverrideForm({ ...overrideForm, courseId: e.target.value })}>
                            {myCourses.map(course => (
                                <option key={course.courseId} value={course.courseId}>
                                    {course.courseCode} - {course.courseName}
                                </option>
                            ))}
                        </select>
                    </FormField>
                    {/* Academic Term ID is securely managed in the background, no need to show it here. */}
                    <FormField label="Override type" required>
                        <select value={overrideForm.type} onChange={e => setOverrideForm({ ...overrideForm, type: e.target.value })}>
                            <option value="capacity">Capacity</option>
                            <option value="prerequisite">Prerequisite</option>
                            <option value="time_conflict">Time conflict</option>
                        </select>
                    </FormField>
                    <FormField label="Reason" required description="Your advisor reads this when reviewing the request.">
                        <textarea rows={3} value={overrideForm.reason} onChange={e => setOverrideForm({ ...overrideForm, reason: e.target.value })} data-autofocus="" />
                    </FormField>
                </form>
            </Dialog>

            <Dialog open={showSwapModal} onClose={() => setShowSwapModal(false)} title="Eligible swap groups" size="lg">
                {swapOptions.length === 0 ? (
                    <EmptyState title="No eligible groups" description="No group in this term has exactly the same courses as your schedule." />
                ) : (
                    swapOptions.map(option => (
                        <section key={option.scheduleGroupId} className="swap-option">
                            <h3>Group {option.groupNumber} ({option.major} - Sem {option.semester})</h3>
                            {option.sessions.map((sess, idx) => (
                                <p key={idx}>
                                    <strong>{sess.courseCode}</strong> ({sess.type}): {sess.day} {sess.startTime}-{sess.endTime}
                                </p>
                            ))}
                        </section>
                    ))
                )}
            </Dialog>
        </div>
    );
}
