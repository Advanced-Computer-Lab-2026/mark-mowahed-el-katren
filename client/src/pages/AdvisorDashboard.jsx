import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, XCircle, Clock, AlertCircle, Bell, ExternalLink } from "lucide-react";
import { API_BASE_URL } from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import "./AdvisorDashboard.css";

export default function AdvisorDashboard() {
    const { token } = useAuth();
    const [overrides, setOverrides] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [notifications, setNotifications] = useState([]);
    const [notificationsLoading, setNotificationsLoading] = useState(false);

    const fetchOverrides = async (authToken) => {
        setLoading(true); setError(null);
        try {
            const res = await fetch(`${API_BASE_URL}/overrides/advisor`, {
                headers: { Authorization: `Bearer ${authToken}` }
            });
            if (!res.ok) throw new Error("Failed to fetch overrides. Check token.");
            const data = await res.json();
            setOverrides(data.overrides || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const fetchNotifications = async (authToken) => {
        setNotificationsLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/notifications?limit=5`, {
                headers: { Authorization: `Bearer ${authToken}` }
            });
            if (res.ok) {
                const data = await res.json();
                setNotifications(data.notifications || []);
            }
        } catch {
            // Notifications optional on dashboard
        } finally {
            setNotificationsLoading(false);
        }
    };

    useEffect(() => {
        if (token) {
            fetchOverrides(token);
            fetchNotifications(token);
        }
    }, [token]);

    const handleAction = async (id, action) => {
        try {
            const res = await fetch(`${API_BASE_URL}/overrides/${id}/resolve`, {
                method: "PUT",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ action: action === "approved" ? "approve" : "reject" })
            });
            if (!res.ok) throw new Error("Failed to update override.");
            
            // Optimistic update
            setOverrides(prev => prev.map(o => o._id === id ? { ...o, status: action } : o));
        } catch (err) {
            alert(err.message);
        }
    };

    const pendingOverrides = overrides.filter(o => o.status === "pending");
    const resolvedOverrides = overrides.filter(o => o.status !== "pending");

    return (
        <div className="advisor-dashboard">
            <div className="page-header">
                <div>
                    <h2>Advisor Dashboard</h2>
                    <p className="muted">Review and manage student override requests</p>
                </div>
                <div className="header-stats" style={{display: 'flex', gap: '15px', alignItems: 'center'}}>
                    <a href="/staff/student-schedules" className="btn btn-outline-primary">View Student Schedules</a>
                    <button className="btn btn-primary" onClick={() => fetchOverrides(token)}>Refresh requests</button>
                    
                    <div className="stat-card" style={{marginLeft: '20px'}}>
                        <span className="stat-value text-warning">{pendingOverrides.length}</span>
                        <span className="stat-label">Pending</span>
                    </div>
                    <div className="stat-card">
                        <span className="stat-value text-success">{resolvedOverrides.length}</span>
                        <span className="stat-label">Resolved</span>
                    </div>
                </div>
            </div>

            {error && <div style={{color: 'var(--danger)', margin: '10px 0'}}>{error}</div>}
            {loading && <div style={{margin: '10px 0'}}>Loading overrides...</div>}

            <div className="dashboard-content">
                {notifications.length > 0 && (
                    <div className="card" style={{ marginBottom: "var(--space-6)" }}>
                        <div className="card-header border-bottom" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <Bell size={18} className="text-warning" />
                                <h3 style={{ margin: 0 }}>Advising Notifications</h3>
                            </div>
                            <Link to="/notifications" className="btn btn-sm btn-outline-primary" style={{ textDecoration: "none" }}>
                                View all notifications →
                            </Link>
                        </div>
                        <div className="override-list">
                            {notifications.map((item) => (
                                <div key={item._id} className="override-card" style={{ display: "grid", gap: "8px" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                            <span className="badge badge-accent">
                                                {item.type ? item.type.replaceAll("_", " ").toUpperCase() : "UPDATE"}
                                            </span>
                                            {item.senderName && (
                                                <span className="badge" title={item.senderEmail}>
                                                    From: {item.senderName} ({item.senderEmail})
                                                </span>
                                            )}
                                        </div>
                                        <span className="request-date">
                                            <Clock size={14} /> {new Date(item.createdAt).toLocaleString()}
                                        </span>
                                    </div>
                                    <h4 style={{ margin: "4px 0 0 0", fontSize: "var(--text-base)" }}>{item.title}</h4>
                                    <p style={{ margin: 0, color: "var(--text-secondary)", whiteSpace: "pre-line" }}>{item.message}</p>
                                    {item.emailPreviewUrl && (
                                        <div style={{ marginTop: "6px", display: "flex", alignItems: "center", gap: "10px" }}>
                                            <a
                                                href={item.emailPreviewUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn btn-sm btn-outline-primary"
                                                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}
                                            >
                                                <ExternalLink size={14} /> View Email ↗
                                            </a>
                                            <span className="muted" style={{ fontSize: "12px" }}>Captured in test inbox</span>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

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
                                <div key={req._id} className="override-card">
                                    <div className="override-header">
                                        <div className="student-info">
                                            <span className="student-name">{req.student?.name || "Unknown Student"}</span>
                                            <span className="badge">{req.student?.email || ""}</span>
                                        </div>
                                        <span className="request-date">
                                            <Clock size={14} /> {new Date(req.createdAt).toLocaleDateString()}
                                        </span>
                                    </div>
                                    
                                    <div className="override-body">
                                        <div className="course-badge">
                                            <strong>{req.course?.canonicalCode || "Course"}</strong>
                                            <span>•</span>
                                            <span className="text-warning">{req.type}</span>
                                        </div>
                                        <p className="request-reason">"{req.reason}"</p>
                                    </div>
                                    
                                    <div className="override-actions">
                                        <button 
                                            className="btn btn-outline-danger"
                                            onClick={() => handleAction(req._id, "rejected")}
                                        >
                                            <XCircle size={16} /> Reject
                                        </button>
                                        <button 
                                            className="btn btn-primary"
                                            onClick={() => handleAction(req._id, "approved")}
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
                                    <tr key={req._id}>
                                        <td>
                                            <div className="font-medium">{req.student?.name}</div>
                                        </td>
                                        <td>{req.course?.canonicalCode}</td>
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
