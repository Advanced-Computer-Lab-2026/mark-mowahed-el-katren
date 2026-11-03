import { useEffect, useState } from "react";
import axiosClient from "../api/axiosClient.js";
import "./CoordinatorDashboard.css";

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
        <div className="coordinator-home">
            <h1>Dashboard</h1>

            <section className="card coordinator-assign" aria-labelledby="assign-group-heading">
                <h2 id="assign-group-heading">Assign a normal student to a schedule group</h2>

                {message && <div className="alert alert-success" role="status">{message}</div>}
                {error && <div className="alert alert-error" role="alert">{error}</div>}

                <form className="coordinator-assign-form" onSubmit={handleAssign}>
                    <div className="form-field">
                        <label htmlFor="assign-student">Student</label>
                        <select id="assign-student" required value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                            <option value="">Select a student...</option>
                            {students.map((s) => (
                                <option key={s._id} value={s._id}>
                                    {s.fullName} ({s.studentId}) - Sem {s.currentSemester}{s.major ? ` - ${s.major}` : ""} - {groupLabel(s._id)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="form-field">
                        <label htmlFor="assign-group">Schedule group</label>
                        <select id="assign-group" required value={scheduleGroupId} onChange={(e) => setScheduleGroupId(e.target.value)}>
                            <option value="">Select a group...</option>
                            {groups.map((g) => (
                                <option key={g._id} value={g._id}>
                                    Group {g.groupNumber} - {g.major} - Semester {g.semester}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <button type="submit" className="btn btn-primary">Assign student</button>
                    </div>
                </form>
            </section>
        </div>
    );
}
