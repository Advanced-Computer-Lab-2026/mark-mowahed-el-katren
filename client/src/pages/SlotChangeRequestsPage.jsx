import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeftRight, Clock, CheckCircle2, XCircle, MinusCircle, Search, UserRound } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import "./SlotChangeRequestsPage.css";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const STATUS_CONFIG = {
    pending:   { label: "Pending",   badgeClass: "badge badge-warning",  Icon: Clock },
    approved:  { label: "Approved",  badgeClass: "badge badge-success",  Icon: CheckCircle2 },
    rejected:  { label: "Rejected",  badgeClass: "badge badge-danger",   Icon: XCircle },
    withdrawn: { label: "Withdrawn", badgeClass: "badge",                Icon: MinusCircle },
};

const SLOT_TYPE_LABELS = {
    lecture: "Lecture",
    tutorial: "Tutorial",
    lab: "Lab",
};

export default function SlotChangeRequestsPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchText, setSearchText] = useState("");
    const [query, setQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [slotTypeFilter, setSlotTypeFilter] = useState("");
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        async function load() {
            setLoading(true);
            setError("");
            try {
                const params = {};
                if (query) params.q = query;
                if (statusFilter) params.status = statusFilter;
                if (slotTypeFilter) params.slotType = slotTypeFilter;
                const { data } = await axiosClient.get("/overrides/list", { params });
                if (!cancelled) setRequests(data.overrides || []);
            } catch (requestError) {
                if (!cancelled) {
                    setRequests([]);
                    setError(requestError.response?.data?.message || "Could not load slot-change requests.");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        load();
        return () => { cancelled = true; };
    }, [query, statusFilter, slotTypeFilter]);

    function handleSearch(event) {
        event.preventDefault();
        setQuery(searchText.trim());
    }

    const isAdvisor = user.permissionRole === "advisor";

    return (
        <section className="scr-page">
            <header className="scr-heading">
                <div>
                    <span className="scr-eyebrow">{isAdvisor ? "Advising" : "Coordination"}</span>
                    <h1>Slot-change requests</h1>
                    <p>{isAdvisor
                        ? "Requests from your assigned advising students."
                        : "All advising-student slot-change requests."
                    }</p>
                </div>
            </header>

            <form className="scr-search" onSubmit={handleSearch}>
                <label htmlFor="scr-query">Search by student name, ID, email or course</label>
                <div>
                    <input id="scr-query" name="q" type="search" value={searchText} onChange={(e) => { setSearchText(e.target.value); if (e.target.value === "") setQuery(""); }} maxLength={100} placeholder="Search slot-change requests" />
                    <button className="btn btn-primary" type="submit"><Search size={16} /> Search</button>
                </div>
            </form>

            <div className="scr-filters">
                <label className="scr-field" htmlFor="scr-status">
                    Status
                    <select id="scr-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                        <option value="">All statuses</option>
                        <option value="pending">Pending</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                        <option value="withdrawn">Withdrawn</option>
                    </select>
                </label>
                    <label className="scr-field" htmlFor="scr-type">
                    Component
                    <select id="scr-type" value={slotTypeFilter} onChange={(e) => setSlotTypeFilter(e.target.value)}>
                        <option value="">All components</option>
                        <option value="lecture">Lecture</option>
                        <option value="tutorial">Tutorial</option>
                        <option value="lab">Lab</option>
                    </select>
                </label>
            </div>

            {error && <div className="scr-message scr-error" role="alert">{error}</div>}

            {loading ? (
                <div className="state" role="status">Loading requests…</div>
            ) : requests.length === 0 ? (
                <div className="card scr-empty">
                    <UserRound size={22} />
                    <p>{query || statusFilter || slotTypeFilter
                        ? "No requests matched your search."
                        : isAdvisor
                            ? "None of your assigned students have submitted slot-change requests."
                            : "No slot-change requests have been submitted yet."
                    }</p>
                </div>
            ) : (
                <div className="card scr-list">
                    {requests.map((request) => {
                        const config = STATUS_CONFIG[request.status] || STATUS_CONFIG.pending;
                        const StatusIcon = config.Icon;
                        return (
                            <div className="scr-row" key={request._id} role="button" tabIndex={0} onClick={() => navigate(`/staff/slot-changes/${request._id}`, { state: { from: location.pathname } })} onKeyDown={(e) => { if (e.key === "Enter") navigate(`/staff/slot-changes/${request._id}`); }}>
                                <span className="scr-avatar" aria-hidden="true">{(request.student?.fullName || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</span>
                                <span className="scr-copy">
                                    <strong>{request.student?.fullName ?? "Unknown"}</strong>
                                    <small>
                                        {[request.student?.studentId, request.course?.canonicalCode, request.course?.title].filter(Boolean).join(" · ")}
                                        {request.preferenceNote ? ` · ${request.preferenceNote}` : ""}
                                    </small>
                                </span>
                                <span className="scr-meta">
                                    <span className={config.badgeClass}><StatusIcon size={14} /> {config.label}</span>
                                    <span className="badge badge-accent">{SLOT_TYPE_LABELS[request.slotType] ?? request.slotType}</span>
                                </span>
                                <span className="scr-date">{dateTime.format(new Date(request.createdAt))}</span>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
