import { useCallback, useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../components/ui";
import "./MyAdvisorPage.css";

function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date(value));
}

/** Req 15: an advising student sees the name and GUC email of their assigned advisor. */
export default function MyAdvisorPage() {
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);
    const retry = useCallback(() => setReloadKey((key) => key + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        setState({ status: "loading" });
        axiosClient.get("/students/me/advisor", { signal: controller.signal })
            .then(({ data }) => setState({ status: "ready", advisor: data.advisor }))
            .catch((error) => {
                if (controller.signal.aborted) return;
                setState({ status: "error", message: error.response?.data?.message || (error.response ? "We could not load your advisor." : "We could not reach the server.") });
            });
        return () => controller.abort();
    }, [reloadKey]);

    return (
        <div className="my-advisor">
            <PageHeader title="My advisor" />
            {state.status === "loading" && <LoadingState label="Loading your advisor..." />}
            {state.status === "error" && <ErrorState message={state.message} onRetry={retry} />}
            {state.status === "ready" && (
                <section className="card my-advisor-card" aria-label="Your advisor">
                    {state.advisor ? <>
                        <strong>{state.advisor.fullName}</strong>
                        <a href={`mailto:${state.advisor.email}`}>{state.advisor.email}</a>
                        {state.advisor.assignedAt && <span className="muted">Your advisor since {formatDate(state.advisor.assignedAt)}</span>}
                    </> : (
                        <EmptyState icon={UserRound} title="No advisor assigned yet" description="A coordinator assigns you an advisor. Their name and email will appear here." />
                    )}
                </section>
            )}
        </div>
    );
}
