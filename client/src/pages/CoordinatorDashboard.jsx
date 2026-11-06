import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, LayoutGrid, UserCheck, UserRoundX, Users } from "lucide-react";
import ExtraHoursDashboard from "./extraHours/ExtraHoursDashboard.jsx";
import axiosClient from "../api/axiosClient.js";
import { ErrorState, LoadingState, PageHeader } from "../components/ui";
import "./CoordinatorDashboard.css";

// Each row opens the filtered list that shows exactly the records it counts.
function buildWork(students, draftGroups) {
    const normal = students.filter((student) => student.studentType === "normal");
    const advising = students.filter((student) => student.studentType === "advising");
    return [
        {
            icon: UserRoundX,
            count: advising.filter((student) => !student.advisor).length,
            label: "Advising students without an advisor",
            to: "/coordinator/advisor-assignments?advisor=none",
        },
        {
            icon: Users,
            count: normal.filter((student) => student.workflowStatus === "Not Started").length,
            label: "Normal students without a schedule group",
            to: `/staff/students?studentType=normal&workflowStatus=${encodeURIComponent("Not Started")}`,
        },
        {
            icon: UserCheck,
            count: advising.filter((student) => student.workflowStatus === "Change Request Pending").length,
            label: "Advising students waiting on an advisor's decision",
            to: `/staff/students?studentType=advising&workflowStatus=${encodeURIComponent("Change Request Pending")}`,
        },
        {
            icon: LayoutGrid,
            count: draftGroups.length,
            label: "Schedule groups still in draft",
            to: "/coordinator/schedule-groups?status=draft",
        },
    ];
}

export default function CoordinatorDashboard() {
    const [work, setWork] = useState(null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setError("");
        try {
            const [studentsRes, groupsRes] = await Promise.all([
                axiosClient.get("/students"),
                axiosClient.get("/schedule-groups", { params: { status: "draft" } }),
            ]);
            setWork(buildWork(studentsRes.data.students, groupsRes.data.groups ?? []));
        } catch (err) {
            setError(err.response?.data?.message || "We could not load your dashboard.");
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    return (
        <div className="dashboard-reading">
            <PageHeader title="Dashboard" />


            {error ? <ErrorState message={error} onRetry={load} /> : !work ? <LoadingState label="Loading your work..." /> : (
                <section className="card coordinator-work" aria-labelledby="coordinator-work-heading">
                    <h2 id="coordinator-work-heading">Your work</h2>
                    <ul>
                        <li><ExtraHoursDashboard coordinator /></li>
                        {work.map(({ icon: Icon, count, label, to }) => (
                            <li key={label}>
                                <Link className="coordinator-work-row" to={to}>
                                    <Icon size={18} aria-hidden="true" />
                                    <span className="coordinator-work-label">{label}</span>
                                    <strong className={count > 0 ? "has-work" : ""}>{count}</strong>
                                    <ChevronRight size={16} aria-hidden="true" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}

export function AdministratorDashboard() {
    return <div className="dashboard-reading"><PageHeader title="Dashboard" /><section className="card coordinator-work" aria-labelledby="administrator-work-heading"><h2 id="administrator-work-heading">Your work</h2><ul>
        <li><ExtraHoursDashboard /></li>
        <li><Link className="coordinator-work-row" to="/staff/extra-hours-financials"><LayoutGrid size={18} aria-hidden="true" /><span className="coordinator-work-label">Review extra-hours financial records</span><ChevronRight size={16} aria-hidden="true" /></Link></li>
        <li><Link className="coordinator-work-row" to="/staff/students"><Users size={18} aria-hidden="true" /><span className="coordinator-work-label">Review student records</span><ChevronRight size={16} aria-hidden="true" /></Link></li>
    </ul></section></div>;
}
