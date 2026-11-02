import { useEffect, useState } from "react";
import axiosClient from "../api/axiosClient.js";
import "./StudentDashboard.css"; // Reuse styling

export default function CoordinatorDashboard() {
    const [students, setStudents] = useState([]);
    const [groups, setGroups] = useState([]);
    const [studentId, setStudentId] = useState("");
    const [scheduleGroupId, setScheduleGroupId] = useState("");
    const [assignments, setAssignments] = useState({});
    const [message, setMessage] = useState(null);
    const [error, setError] = useState(null);

    async function load() {
        try {
            const [studentsRes, groupsRes] = await Promise.all([
                axiosClient.get("/students"),
                axiosClient.get("/schedules/groups"),
            ]);
            // Req 30 applies to normal students only.
            setStudents(studentsRes.data.students.filter((s) => s.studentType !== "advising"));
            setGroups(groupsRes.data.groups);
            setAssignments(groupsRes.data.assignments || {});
        } catch (err) {
            setError(err.response?.data?.message || "Could not load students and groups.");
        }
    }

    useEffect(() => {
        load();
    }, []);

    function groupLabel(studentDbId) {
        const group = groups.find((g) => g._id === assignments[studentDbId]);
        return group ? `Group ${group.groupNumber}` : "No group";
    }

    const handleAssign = async (e) => {
        e.preventDefault();
        setMessage(null);
        setError(null);
        try {
            const { data } = await axiosClient.put(`/schedules/students/${studentId}/standard-group`, { scheduleGroupId });
            setMessage(data.message);
            setStudentId("");
            setScheduleGroupId("");
            load();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to assign student");
        }
    };

    return (
        <div className="dashboard-grid" style={{ maxWidth: "800px", margin: "40px auto" }}>
            <div className="card" style={{ padding: "30px", width: "100%" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                    <h2 style={{ margin: 0 }}>Coordinator Dashboard (Dev)</h2>
                    <a href="/staff/student-schedules" className="btn btn-outline-primary">View Student Schedules</a>
                </div>

                <h3 style={{ marginBottom: "15px" }}>Assign Normal Student to Schedule Group (Req 30)</h3>

                {message && <div style={{ padding: "10px", backgroundColor: "var(--success-soft)", color: "var(--success)", borderRadius: "4px", marginBottom: "15px" }}>{message}</div>}
                {error && <div style={{ padding: "10px", backgroundColor: "var(--danger-soft)", color: "var(--danger)", borderRadius: "4px", marginBottom: "15px" }}>{error}</div>}

                <form onSubmit={handleAssign} style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                    <div>
                        <label style={{ display: "block", marginBottom: "5px" }}>Student</label>
                        <select
                            required
                            className="form-control"
                            value={studentId}
                            onChange={(e) => setStudentId(e.target.value)}
                            style={{ width: "100%", padding: "10px", borderRadius: "4px", border: "1px solid var(--border-strong)" }}
                        >
                            <option value="">Select a student...</option>
                            {students.map((s) => (
                                <option key={s._id} value={s._id}>
                                    {s.fullName} ({s.studentId}) - Sem {s.currentSemester}{s.major ? ` - ${s.major}` : ""} - {groupLabel(s._id)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label style={{ display: "block", marginBottom: "5px" }}>Schedule Group</label>
                        <select
                            required
                            className="form-control"
                            value={scheduleGroupId}
                            onChange={(e) => setScheduleGroupId(e.target.value)}
                            style={{ width: "100%", padding: "10px", borderRadius: "4px", border: "1px solid var(--border-strong)" }}
                        >
                            <option value="">Select a group...</option>
                            {groups.map((g) => (
                                <option key={g._id} value={g._id}>
                                    Group {g.groupNumber} - {g.major} - Semester {g.semester}
                                </option>
                            ))}
                        </select>
                    </div>
                    <button type="submit" className="btn btn-primary" style={{ marginTop: "10px", padding: "10px" }}>
                        Assign / Reassign Student
                    </button>
                </form>
            </div>
        </div>
    );
}
