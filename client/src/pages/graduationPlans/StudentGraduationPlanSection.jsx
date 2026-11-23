import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { GraduationCap, Pencil, Plus } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui";
import {
    PLAN_STATUS_LABELS,
    formatDateTime,
    statusBadge,
} from "./graduationPlansShared.js";
import "./GraduationPlans.css";

export default function StudentGraduationPlanSection() {
    const { student } = useOutletContext();
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);
    const retry = useCallback(() => setReloadKey((value) => value + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setState({ status: "loading" });
            try {
                const { data } = await axiosClient.get(`/graduation-plans/students/${student._id}`, { signal: controller.signal });
                setState({ status: "ready", plan: data.plan });
            } catch (error) {
                if (controller.signal.aborted) return;
                if (error.response?.status === 404) setState({ status: "empty" });
                else setState({ status: "error", message: error.response?.data?.message || "We could not load this student's graduation plan." });
            }
        }
        load();
        return () => controller.abort();
    }, [reloadKey, student._id]);

    if (state.status === "loading") return <LoadingState label="Loading graduation plan..." />;
    if (state.status === "error") return <section className="card"><ErrorState message={state.message} onRetry={retry} /></section>;
    if (state.status === "empty") {
        return (
            <section className="card">
                <EmptyState
                    icon={GraduationCap}
                    title="No graduation plan yet"
                    description="Start a private draft for this advising student. It remains visible only to you until you submit it for Coordinator review."
                    action={<Link className="btn btn-primary" to={`/advisor/graduation-plans/new?studentId=${student._id}`}><Plus size={16} aria-hidden="true" />Start private draft</Link>}
                />
            </section>
        );
    }

    const { plan } = state;
    return (
        <section className="card graduation-plan-assignments" aria-labelledby="student-graduation-plan-heading">
            <div className="graduation-plan-term-head">
                <div><h2 id="student-graduation-plan-heading">Graduation plan</h2><p className="muted">Updated {formatDateTime(plan.updatedAt)}</p></div>
                <span className={statusBadge(plan.status)}>{PLAN_STATUS_LABELS[plan.status]}</span>
            </div>
            <p>{plan.entries.length} remaining {plan.entries.length === 1 ? "course" : "courses"} assigned.</p>
            <div className="graduation-plan-actions">
                <Link className="btn btn-outline-primary" to={`/advisor/graduation-plans/${plan._id}`}>Open plan</Link>
                {plan.canEdit && <Link className="btn" to={`/advisor/graduation-plans/${plan._id}/edit`}><Pencil size={16} aria-hidden="true" />Edit private draft</Link>}
            </div>
        </section>
    );
}
