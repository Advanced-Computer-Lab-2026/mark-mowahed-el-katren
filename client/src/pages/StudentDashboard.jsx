import { useState } from "react";
import { AlertCircle, Clock, Calendar as CalendarIcon, ArrowRight, CheckCircle2 } from "lucide-react";
import "./StudentDashboard.css";

// Mock data to demonstrate UI before backend integration
const mockSchedule = [
    { id: 1, course: "CS301", title: "Operating Systems", type: "Lecture", day: "Mon", start: "10:00", end: "11:50", location: "Hall A", conflict: true },
    { id: 2, course: "MATH202", title: "Linear Algebra", type: "Tutorial", day: "Mon", start: "11:00", end: "12:50", location: "Room 304", conflict: true },
    { id: 3, course: "SWE305", title: "Software Engineering", type: "Lecture", day: "Wed", start: "14:00", end: "15:50", location: "Hall C", conflict: false },
    { id: 4, course: "CS301", title: "Operating Systems", type: "Lab", day: "Thu", start: "09:00", end: "11:50", location: "Lab 2", conflict: false },
];

const days = ["Sun", "Mon", "Tue", "Wed", "Thu"];
const timeSlots = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];

export default function StudentDashboard() {
    const [selectedCourse, setSelectedCourse] = useState(null);
    const conflicts = mockSchedule.filter(c => c.conflict);

    return (
        <div className="dashboard-grid">
            {/* Main Calendar View */}
            <div className="calendar-section card">
                <div className="section-header">
                    <h3>Weekly Schedule</h3>
                    <div className="calendar-actions">
                        <button className="btn"><CalendarIcon size={16} /> Sync</button>
                        <button className="btn btn-primary">Add Course</button>
                    </div>
                </div>
                
                <div className="calendar-grid-container">
                    {/* Placeholder for complex grid, showing a list format for now for simplicity, 
                        but in a real dense UI this would be a CSS Grid calendar */}
                    <div className="calendar-timeline">
                        <div className="time-col">
                            {timeSlots.map(time => <div key={time} className="time-slot-label">{time}</div>)}
                        </div>
                        <div className="days-col">
                            {days.map(day => (
                                <div key={day} className="day-col">
                                    <div className="day-label">{day}</div>
                                    <div className="day-content">
                                        {mockSchedule.filter(c => c.day === day).map(course => (
                                            <div key={course.id} className={`schedule-block type-${course.type.toLowerCase()} ${course.conflict ? 'has-conflict' : ''}`}>
                                                <div className="block-title">{course.course}</div>
                                                <div className="block-type">{course.type}</div>
                                                <div className="block-time">{course.start} - {course.end}</div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Right Sidebar: Conflicts & Actions */}
            <div className="action-sidebar">
                {conflicts.length > 0 && (
                    <div className="conflict-panel card border-danger">
                        <div className="panel-header warning-header">
                            <AlertCircle size={18} className="text-danger" />
                            <h4>Schedule Conflicts</h4>
                        </div>
                        <div className="panel-content">
                            <p className="text-sm muted mb-3">
                                You have overlapping sessions. Please resolve them to finalize registration.
                            </p>
                            <div className="conflict-list">
                                {conflicts.map(c => (
                                    <div key={c.id} className="conflict-item">
                                        <div className="course-name">{c.course} ({c.type})</div>
                                        <div className="course-time">{c.day} {c.start}-{c.end}</div>
                                    </div>
                                ))}
                            </div>
                            <button className="btn btn-primary w-full mt-3">View Alternatives</button>
                        </div>
                    </div>
                )}

                <div className="stats-panel card">
                    <div className="panel-header">
                        <h4>Registration Status</h4>
                    </div>
                    <div className="panel-content">
                        <div className="stat-row">
                            <span className="muted">Total Credits</span>
                            <span className="font-medium">14 / 18</span>
                        </div>
                        <div className="stat-row">
                            <span className="muted">Status</span>
                            <span className="badge badge-warning">Action Required</span>
                        </div>
                        
                        <div className="mt-4 pt-4 border-top">
                            <h5 className="text-sm mb-2 font-medium">Pending Overrides</h5>
                            <div className="override-item">
                                <div className="override-title">SWE305 Capacity</div>
                                <span className="badge">Pending</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
