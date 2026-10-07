import { useEffect, useState } from "react";
import { Mail, UserRound } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import "./AdminPages.css";
import "./AdvisorPages.css";

function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date(value));
}

function initials(name) {
    return name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
}

/** Req 15: an advising student sees the name and GUC email of their assigned advisor. */
export default function MyAdvisorPage() {
    const [advisor, setAdvisor] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        axiosClient
            .get("/students/me/advisor")
            .then(({ data }) => setAdvisor(data.advisor))
            .catch((requestError) => {
                setError(
                    requestError.response
                        ? requestError.response.data?.message || "We could not load your advisor."
                        : "We could not reach the server. Please try again."
                );
            })
            .finally(() => setLoading(false));
    }, []);

    return (
        <div className="admin-page my-advisor-page">
            <div className="page-title-row">
                <div>
                    <span className="eyebrow">Advising</span>
                    <h1>My advisor</h1>
                    <p>Your assigned academic advisor and how to reach them.</p>
                </div>
            </div>

            {error && <div className="alert alert-error" role="alert">{error}</div>}

            <section className="card admin-panel">
                {loading ? (
                    <div className="state" role="status">Loading your advisor…</div>
                ) : advisor ? (
                    <div className="person-card">
                        <span className="person-avatar" aria-hidden="true">{initials(advisor.fullName)}</span>
                        <div className="person-copy">
                            <strong>{advisor.fullName}</strong>
                            <a href={`mailto:${advisor.email}`}><Mail size={13} /> {advisor.email}</a>
                            {advisor.assignedAt && <span>Your advisor since {formatDate(advisor.assignedAt)}</span>}
                        </div>
                    </div>
                ) : !error && (
                    <div className="admin-empty">
                        <UserRound size={24} />
                        <strong>No advisor assigned yet</strong>
                        <span>The coordinator will assign you an advisor. Their name and email will appear here.</span>
                    </div>
                )}
            </section>
        </div>
    );
}
