import { useEffect, useState } from "react";
import axiosClient from "../api/axiosClient.js";

/**
 * Placeholder landing page for the scaffold step. It calls GET /api/health
 * on load and reports whether the API responded and whether the API's
 * connection to MongoDB is up. Once auth exists, this page is replaced
 * by the login screen.
 */
export default function HealthCheck() {
    const [state, setState] = useState({ loading: true, data: null, error: null });

    useEffect(() => {
        let cancelled = false;

        axiosClient
            .get("/health")
            .then((res) => {
                if (!cancelled) setState({ loading: false, data: res.data, error: null });
            })
            .catch((err) => {
                if (!cancelled) {
                    setState({
                        loading: false,
                        data: null,
                        error: err.message || "Request failed",
                    });
                }
            });

        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <main style={{ maxWidth: 480, margin: "80px auto", padding: "0 24px" }}>
            <h1 style={{ fontSize: 20, fontWeight: 500 }}>University Scheduling System</h1>
            <p style={{ color: "#555" }}>Sprint 1 scaffold — connectivity check</p>

            <div
                style={{
                    marginTop: 24,
                    padding: 16,
                    border: "1px solid #ddd",
                    borderRadius: 8,
                }}
            >
                {state.loading && <p>Checking connection to the API…</p>}

                {state.error && (
                    <p>
                        <span className="status-dot down" />
                        Could not reach the API at{" "}
                        <code>{import.meta.env.VITE_API_URL || "http://localhost:5000/api"}</code>.
                        Make sure the server is running (<code>npm run dev</code> in{" "}
                        <code>/server</code>).
                    </p>
                )}

                {state.data && (
                    <>
                        <p>
                            <span className="status-dot ok" />
                            API is up.
                        </p>
                        <p>
                            <span
                                className={`status-dot ${state.data.database === "connected" ? "ok" : "down"}`}
                            />
                            Database status: <strong>{state.data.database}</strong>
                        </p>
                        <p style={{ color: "#777", fontSize: 13 }}>
                            Checked at {new Date(state.data.timestamp).toLocaleTimeString()}
                        </p>
                    </>
                )}
            </div>
        </main>
    );
}