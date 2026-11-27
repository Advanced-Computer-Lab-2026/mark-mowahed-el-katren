import { useCallback, useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui";
import GraduationPlanView from "./GraduationPlanView.jsx";
import { EXIT_EXAM_STATUS_LABELS, formatDateTime, requestError, statusBadge } from "./graduationPlansShared.js";
import "./GraduationPlans.css";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";

export default function MyGraduationPlanPage() {
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);
    const retry = useCallback(() => setReloadKey((value) => value + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setState({ status: "loading" });
            try {
                const [planResult, requestResult] = await Promise.all([
                    axiosClient.get("/graduation-plans/me/accepted", { signal: controller.signal })
                        .catch((error) => error.response?.status === 404 ? { data: { plan: null } } : Promise.reject(error)),
                    axiosClient.get("/exit-exam-requests/me", { signal: controller.signal }),
                ]);
                setState({ status: "ready", plan: planResult.data.plan, requests: requestResult.data.requests });
            } catch (error) {
                if (controller.signal.aborted) return;
                if (error.response?.status === 404) setState({ status: "empty" });
                else setState({ status: "error", message: requestError(error, "We could not load your graduation plan.") });
            }
        }
        load();
        return () => controller.abort();
    }, [reloadKey]);

    return (
        <div className="my-graduation-plan">
            <WorkspaceHeader workspace="academicRecord" title="My graduation plan" note="Your accepted graduation plan and exit-exam request decisions." />
            {state.status === "loading" && <LoadingState label="Loading your graduation plan and exit-exam requests..." />}
            {state.status === "error" && <ErrorState message={state.message} onRetry={retry} />}
            {state.status === "ready" && <>
                <section className="card student-exit-exam-requests" aria-labelledby="my-exit-exam-requests-heading">
                    <h2 id="my-exit-exam-requests-heading">Exit-exam requests</h2>
                    {state.requests.length === 0 ? (
                        <p className="muted">You have no exit-exam requests.</p>
                    ) : (
                        <ol>
                            {state.requests.map((request) => (
                                <li key={request._id}>
                                    <div className="student-exit-exam-request-heading">
                                        <div><strong>{request.courseCode}</strong> — {request.courseTitle}<small>Submitted {formatDateTime(request.submittedAt)}</small></div>
                                        <span className={statusBadge(request.status)}>{EXIT_EXAM_STATUS_LABELS[request.status]}</span>
                                    </div>
                                    <p><strong>Advisor's explanation:</strong> {request.reason}</p>
                                    {request.responseNote
                                        ? <p><strong>Coordinator response:</strong> {request.responseNote}</p>
                                        : <p className="muted">The coordinator has not responded yet.</p>}
                                </li>
                            ))}
                        </ol>
                    )}
                </section>
                {state.plan
                    ? <GraduationPlanView plan={state.plan} showPeople={false} />
                    : <section className="card"><EmptyState icon={GraduationCap} title="No accepted graduation plan yet" description="Your advisor prepares and submits the plan. It appears here after the coordinator accepts it." /></section>}
            </>}
        </div>
    );
}
