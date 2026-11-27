import { useEffect, useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GraduationCap, Plus } from "lucide-react";
import StartPlanDialog from "./StartPlanDialog.jsx";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import {
    PLAN_STATUS_LABELS,
    formatDateTime,
    planBasePath,
    statusBadge,
} from "./graduationPlansShared.js";
import "./GraduationPlans.css";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";

function DateFilter({ label, value, onChange }) {
    const id = useId();
    return (
        <div className="list-filter">
            <label htmlFor={id}>{label}</label>
            <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}

export default function GraduationPlanListPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [notice, dismissNotice] = useLocationNotice();
    const coordinator = user.permissionRole === "coordinator";
    const basePath = planBasePath(user.permissionRole);
    const filterKeys = coordinator
        ? ["status", "advisor", "submittedFrom", "submittedTo"]
        : ["status"];
    const query = useListQuery({
        filterKeys,
        load: async (params, signal) => (await axiosClient.get("/graduation-plans", { params, signal })).data.plans,
    });
    const [advisors, setAdvisors] = useState([]);
    const [starting, setStarting] = useState(false);

    useEffect(() => {
        if (!coordinator) return undefined;
        const controller = new AbortController();
        axiosClient.get("/graduation-plans", { signal: controller.signal }).then(({ data }) => {
            const unique = new Map(data.plans.map((plan) => [plan.advisor._id, plan.advisor.fullName]));
            setAdvisors([...unique].sort((left, right) => left[1].localeCompare(right[1])));
        }).catch(() => {});
        return () => controller.abort();
    }, [coordinator]);

    function openRow(event, id) {
        if (event.target.closest("a, button, input, select")) return;
        navigate(`${basePath}/${id}${query.search}`);
    }

    const rows = query.rows;
    const resultLabel = query.initialLoading
        ? "Loading..."
        : query.refreshing
            ? "Updating..."
            : rows
                ? `${rows.length} ${rows.length === 1 ? "plan" : "plans"}${query.activeCount ? " match" : ""}`
                : "";

    return (
        <div className="graduation-plans-page">
            <WorkspaceHeader
                workspace="graduation"
                title="Graduation plans"
                description={coordinator ? "Review submitted plans and confirm one-year completion." : "Continue private drafts and follow submitted plans."}
                actions={!coordinator && <Button variant="primary" icon={Plus} onClick={() => setStarting(true)}>Start a plan</Button>}
            />
            {!coordinator && starting && <StartPlanDialog open onClose={() => setStarting(false)} plannedStudentIds={new Set((query.rows ?? []).map((plan) => String(plan.student?._id)))} />}
            {notice && <Alert tone="success" onDismiss={dismissNotice}>{notice}</Alert>}

            <ListToolbar
                query={query}
                searchLabel="Search by student ID, advisor name or GUC email"
                resultLabel={resultLabel}
            >
                <FilterSelect label="Status" value={query.filters.status} onChange={(value) => query.setFilter("status", value)}>
                    <option value="">All statuses</option>
                    {!coordinator && <option value="draft">Private draft</option>}
                    <option value="submitted">Awaiting coordinator</option>
                    <option value="accepted">Accepted</option>
                </FilterSelect>
                {coordinator && <>
                    <FilterSelect label="Advisor" value={query.filters.advisor} onChange={(value) => query.setFilter("advisor", value)}>
                        <option value="">All Advisors</option>
                        {advisors.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                    </FilterSelect>
                    <DateFilter label="Submitted from" value={query.filters.submittedFrom} onChange={(value) => query.setFilter("submittedFrom", value)} />
                    <DateFilter label="Submitted to" value={query.filters.submittedTo} onChange={(value) => query.setFilter("submittedTo", value)} />
                </>}
            </ListToolbar>

            {query.error && rows && <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>{query.error} The list below may be out of date.</Alert>}
            {query.initialLoading ? (
                <LoadingState label="Loading graduation plans..." />
            ) : !rows ? (
                <ErrorState message={query.error} onRetry={query.retry} />
            ) : rows.length === 0 ? (
                <section className="card">
                    {query.activeCount
                        ? <EmptyState icon={GraduationCap} title="No graduation plans match" description="Change your search, or use Clear filters above the list." />
                        : <EmptyState
                            icon={GraduationCap}
                            title={coordinator ? "No submitted graduation plans" : "No graduation plans yet"}
                            description={coordinator ? "Submitted plans appear here when an advisor finishes one." : "Choose Start a plan, or open an advising student's record and use its Graduation plan tab."}
                        />}
                </section>
            ) : (
                <div className={`card graduation-plans-table-wrap ${query.refreshing ? "is-refreshing" : ""}`} aria-busy={query.refreshing}>
                    <table className="table graduation-plans-table">
                        <thead><tr><th>Student</th><th>Advisor</th><th>Status</th><th>Courses</th><th>Submitted</th><th>Last updated</th></tr></thead>
                        <tbody>
                            {rows.map((plan) => (
                                <tr key={plan._id} onClick={(event) => openRow(event, plan._id)}>
                                    <td className="graduation-plan-student"><Link to={`${basePath}/${plan._id}${query.search}`}>{plan.student.fullName}</Link><small>{plan.student.studentId} · {plan.student.email}</small></td>
                                    <td>{plan.advisor.fullName}<small>{plan.advisor.email}</small></td>
                                    <td><span className={statusBadge(plan.status)}>{PLAN_STATUS_LABELS[plan.status]}</span></td>
                                    <td>{plan.entries.length}</td>
                                    <td>{formatDateTime(plan.submittedAt)}</td>
                                    <td>{formatDateTime(plan.updatedAt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
