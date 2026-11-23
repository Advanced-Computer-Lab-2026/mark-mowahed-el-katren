import { useCallback, useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../../components/ui";
import GraduationPlanView from "./GraduationPlanView.jsx";
import { requestError } from "./graduationPlansShared.js";
import "./GraduationPlans.css";

export default function MyGraduationPlanPage() {
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);
    const retry = useCallback(() => setReloadKey((value) => value + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setState({ status: "loading" });
            try {
                const { data } = await axiosClient.get("/graduation-plans/me/accepted", { signal: controller.signal });
                setState({ status: "ready", plan: data.plan });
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
            <PageHeader title="My graduation plan" description="Your accepted path through the remaining graduation requirements." />
            {state.status === "loading" && <LoadingState label="Loading your graduation plan..." />}
            {state.status === "error" && <ErrorState message={state.message} onRetry={retry} />}
            {state.status === "empty" && <section className="card"><EmptyState icon={GraduationCap} title="No accepted graduation plan yet" description="Your Advisor prepares and submits the plan. It appears here after the Coordinator accepts it." /></section>}
            {state.status === "ready" && <GraduationPlanView plan={state.plan} showPeople={false} />}
        </div>
    );
}
