import { useState } from "react";
import "./StudentDashboard.css"; // Reuse styling

export default function CoordinatorDashboard() {
    const [token, setToken] = useState(localStorage.getItem("coordinator_token") || "");
    const [studentId, setStudentId] = useState("");
    const [scheduleGroupId, setScheduleGroupId] = useState("");
    const [message, setMessage] = useState(null);
    const [error, setError] = useState(null);

    const handleAssign = async (e) => {
        e.preventDefault();
        setMessage(null);
        setError(null);
        localStorage.setItem("coordinator_token", token);

        try {
            const res = await fetch(`http://localhost:5000/api/schedules/students/${studentId}/standard-group`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ scheduleGroupId })
            });
            const data = await res.json();
            if (res.ok) {
                setMessage(data.message);
                setStudentId("");
                setScheduleGroupId("");
            } else {
                throw new Error(data.message || "Failed to assign student");
            }
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="dashboard-grid" style={{maxWidth: '800px', margin: '40px auto'}}>
            <div className="card" style={{padding: '30px', width: '100%'}}>
                <h2 style={{marginBottom: '20px'}}>Coordinator Dashboard (Dev)</h2>
                
                <div style={{marginBottom: '20px'}}>
                    <label style={{display: 'block', marginBottom: '5px'}}>Coordinator Token</label>
                    <input 
                        type="password" 
                        placeholder="Paste Coordinator Bearer Token" 
                        value={token}
                        onChange={(e) => setToken(e.target.value)} 
                        className="form-control"
                        style={{width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid #ddd'}}
                    />
                </div>

                <hr style={{margin: '20px 0', borderColor: '#eee'}} />

                <h3 style={{marginBottom: '15px'}}>Assign Normal Student to Schedule Group (Req 30)</h3>
                
                {message && <div style={{padding: '10px', backgroundColor: '#e6fffa', color: '#047481', borderRadius: '4px', marginBottom: '15px'}}>{message}</div>}
                {error && <div style={{padding: '10px', backgroundColor: '#fff5f5', color: '#c53030', borderRadius: '4px', marginBottom: '15px'}}>{error}</div>}

                <form onSubmit={handleAssign} style={{display: 'flex', flexDirection: 'column', gap: '15px'}}>
                    <div>
                        <label style={{display: 'block', marginBottom: '5px'}}>Student DB Object ID</label>
                        <input 
                            required 
                            type="text" 
                            className="form-control"
                            value={studentId} 
                            onChange={(e) => setStudentId(e.target.value)} 
                            style={{width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid #ddd'}}
                            placeholder="e.g. 65c2a1..."
                        />
                    </div>
                    <div>
                        <label style={{display: 'block', marginBottom: '5px'}}>Schedule Group DB Object ID</label>
                        <input 
                            required 
                            type="text" 
                            className="form-control"
                            value={scheduleGroupId} 
                            onChange={(e) => setScheduleGroupId(e.target.value)} 
                            style={{width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid #ddd'}}
                            placeholder="e.g. 65c2a1..."
                        />
                    </div>
                    <button type="submit" className="btn btn-primary" style={{marginTop: '10px', padding: '10px'}}>
                        Assign / Reassign Student
                    </button>
                </form>
            </div>
        </div>
    );
}
