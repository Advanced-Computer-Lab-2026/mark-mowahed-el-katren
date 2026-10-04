import { useState } from "react";
import { CheckCircle2, XCircle, Clock, AlertCircle } from "lucide-react";
import "./AdvisorDashboard.css";

// Mock data for advisor overrides
const mockOverrides = [
    {
        id: "OVR-001",
        studentName: "Alex Johnson",
        studentId: "STU-2024-101",
        course: "SWE305",
        type: "Capacity Override",
        status: "pending",
        date: "Oct 24, 2026",
        reason: "Need this course to graduate this semester. Only 1 seat short."
    },
    {
        id: "OVR-002",
        studentName: "Sarah Smith",
        studentId: "STU-2024-188",
        course: "CS301",
        type: "Prerequisite Override",
        status: "pending",
        date: "Oct 23, 2026",
        reason: "Taking the corequisite concurrently as approved by dept head."
    },
    {
        id: "OVR-003",
        studentName: "Mike Peters",
        studentId: "STU-2024-205",
        course: "MATH202",
        type: "Time Conflict",
        status: "approved",
        date: "Oct 22, 2026",
        reason: "15 min overlap with another course, instructor approved late arrival."
    }
];

export default function AdvisorDashboard() {
    const [overrides, setOverrides] = useState(mockOverrides);

    const pendingOverrides = overrides.filter(o => o.status === "pending");
    const resolvedOverrides = overrides.filter(o => o.status !== "pending");

    const handleAction = (id, action) => {
        setOverrides(prev => 
            prev.map(override => 
                override.id === id ? { ...override, status: action } : override
            )
        );
    };

    return (
        <div className="advisor-dashboard">
            <div className="page-header">
                <div>
                    <h2>Advisor Dashboard</h2>
                    <p className="muted">Review and manage student override requests</p>
                </div>
                <div className="header-stats">
                    <div className="stat-card">
                        <span className="stat-value text-warning">{pendingOverrides.length}</span>
                        <span className="stat-label">Pending</span>
                    </div>
                    <div className="stat-card">
                        <span className="stat-value text-success">{resolvedOverrides.length}</span>
                        <span className="stat-label">Resolved</span>
                    </div>
                </div>
            </div>

            <div className="dashboard-content">
                <div className="card">
                    <div className="card-header border-bottom">
                        <h3>Pending Requests</h3>
                    </div>
                    
                    {pendingOverrides.length === 0 ? (
                        <div className="state">
                            <CheckCircle2 size={32} className="text-success mb-3" />
                            <p>All caught up! No pending requests.</p>
                        </div>
                    ) : (
                        <div className="override-list">
                            {pendingOverrides.map(req => (
                                <div key={req.id} className="override-card">
                                    <div className="override-header">
                                        <div className="student-info">
                                            <span className="student-name">{req.studentName}</span>
                                            <span className="badge">{req.studentId}</span>
                                        </div>
                                        <span className="request-date">
                                            <Clock size={14} /> {req.date}
                                        </span>
                                    </div>
                                    
                                    <div className="override-body">
                                        <div className="course-badge">
                                            <strong>{req.course}</strong>
                                            <span>•</span>
                                            <span className="text-warning">{req.type}</span>
                                        </div>
                                        <p className="request-reason">"{req.reason}"</p>
                                    </div>
                                    
                                    <div className="override-actions">
                                        <button 
                                            className="btn btn-outline-danger"
                                            onClick={() => handleAction(req.id, "rejected")}
                                        >
                                            <XCircle size={16} /> Reject
                                        </button>
                                        <button 
                                            className="btn btn-primary"
                                            onClick={() => handleAction(req.id, "approved")}
                                        >
                                            <CheckCircle2 size={16} /> Approve
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {resolvedOverrides.length > 0 && (
                    <div className="card mt-6">
                        <div className="card-header border-bottom">
                            <h3>Recently Resolved</h3>
                        </div>
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>Student</th>
                                    <th>Course</th>
                                    <th>Type</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {resolvedOverrides.map(req => (
                                    <tr key={req.id}>
                                        <td>
                                            <div className="font-medium">{req.studentName}</div>
                                            <div className="text-xs muted">{req.studentId}</div>
                                        </td>
                                        <td>{req.course}</td>
                                        <td>{req.type}</td>
                                        <td>
                                            <span className={`badge ${req.status === 'approved' ? 'badge-success' : 'badge-danger'}`}>
                                                {req.status.charAt(0).toUpperCase() + req.status.slice(1)}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
