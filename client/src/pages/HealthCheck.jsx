import { useEffect, useState } from "react";
import axiosClient from "../api/axiosClient.js";
import { Alert, LoadingState } from "../components/ui";
import "./HealthCheck.css";

/** A public page reporting whether the API and its database are reachable. */
export default function HealthCheck() {
    const [state, setState] = useState({ status: "loading" });

    useEffect(() => {
        const controller = new AbortController();
        axiosClient.get("/health", { signal: controller.signal })
            .then(({ data }) => setState({ status: "ready", data }))
            .catch(() => {
                if (!controller.signal.aborted) setState({ status: "error" });
            });
        return () => controller.abort();
    }, []);

    const databaseUp = state.data?.database === "connected";

    return (
        <main className="health-page">
            <h1>System status</h1>
            {state.status === "loading" && <LoadingState label="Checking the service..." />}
            {state.status === "error" && <Alert tone="error">The service can't be reached right now.</Alert>}
            {state.status === "ready" && (
                <>
                    <Alert tone={databaseUp ? "success" : "warning"}>{databaseUp ? "All systems are working." : "The service is up, but its database can't be reached."}</Alert>
                    <p className="muted">Checked at {new Date(state.data.timestamp).toLocaleTimeString()}</p>
                </>
            )}
        </main>
    );
}
