import { useState, useEffect } from "react";
import { CheckCircle2, XCircle, Clock, AlertCircle } from "lucide-react";
import "./AdvisorDashboard.css";

export default function AdvisorDashboard() {
    const [overrides, setOverrides] = useState([]);
    const [token, setToken] = useState(localStorage.getItem("advisor_token") || "");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const fetchOverrides = async (authToken) => {
        setLoading(true); setError(null);
        try {
            const res = await fetch("http://localhost:5000/api/overrides/advisor", {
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

    useEffect(() => {
        if (token) {
            localStorage.setItem("advisor_token", token);
            fetchOverrides(token);
        }
    }, [token]);

    const handleAction = async (id, action) => {
        try {
            const res = await fetch(`http://localhost:5000/api/overrides/${id}/resolve`, {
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
                    <input 
                        type="password" placeholder="Paste Advisor Token" value={token}
                        onChange={(e) => setToken(e.target.value)} className="form-control"
                        style={{padding: '5px 10px', borderRadius: '4px', border: '1px solid #ddd'}}
                    />
                    <button className="btn btn-primary" onClick={() => fetchOverrides(token)}>Sync API</button>
                    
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

            {error && <div style={{color: 'red', margin: '10px 0'}}>{error}</div>}
            {loading && <div style={{margin: '10px 0'}}>Loading overrides...</div>}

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
