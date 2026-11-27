import { Link, useLocation } from "react-router-dom";
import { ArrowLeftRight, ChevronRight, Clock, CheckCircle2, XCircle, MinusCircle } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import ListToolbar, { FilterSelect } from "../components/patterns/ListToolbar.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../components/ui";
import useListQuery from "../hooks/useListQuery.js";
import "./SlotChangeRequestsPage.css";
import WorkspaceHeader from "../components/patterns/WorkspaceHeader.jsx";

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

// Uses the shared list pattern (2026-11-27): search applies as you type, filters live in the address,
// and each row is a real link that remembers the filtered list for its Back link.
export default function SlotChangeRequestsPage() {
    const { user } = useAuth();
    const { pathname, search } = useLocation();
    const isAdvisor = user.permissionRole === "advisor";
    const query = useListQuery({
        filterKeys: ["status", "slotType"],
        load: async (params, signal) => (await axiosClient.get("/overrides/list", { params, signal })).data.overrides || [],
    });
    const { filters, rows } = query;
    const count = rows?.length ?? 0;

    return (
        <section className="scr-page">
            <WorkspaceHeader
                workspace="requests"
                title="Slot-change requests"
                description={isAdvisor ? "Requests from your assigned advising students." : "Every advising student's slot-change requests."}
            />

            <ListToolbar
                query={query}
                searchLabel="Search by student name, ID, email or course"
                resultLabel={rows ? `${count} ${count === 1 ? "request" : "requests"}` : ""}
            >
                <FilterSelect label="Status" value={filters.status} onChange={(value) => query.setFilter("status", value)}>
                    <option value="">All statuses</option>
                    {Object.entries(STATUS_CONFIG).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
                </FilterSelect>
                <FilterSelect label="Session" value={filters.slotType} onChange={(value) => query.setFilter("slotType", value)}>
                    <option value="">All sessions</option>
                    {Object.entries(SLOT_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </FilterSelect>
            </ListToolbar>

            {query.error && rows && <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>{query.error} The results below may be out of date.</Alert>}

            {query.initialLoading ? <LoadingState label="Loading requests..." /> : !rows ? <ErrorState message={query.error} onRetry={query.retry} /> : rows.length === 0 ? (
                <div className="card">
                    {query.activeCount > 0
                        ? <EmptyState icon={ArrowLeftRight} title="No requests match these filters" description="Change your search, or use Clear filters above the list." />
                        : <EmptyState icon={ArrowLeftRight} title="No slot-change requests yet" description={isAdvisor ? "Requests from your assigned students appear here." : "Requests from advising students appear here."} />}
                </div>
            ) : (
                <ul className={`card scr-list${query.refreshing ? " is-refreshing" : ""}`} aria-busy={query.refreshing}>
                    {rows.map((request) => {
                        const config = STATUS_CONFIG[request.status] || STATUS_CONFIG.pending;
                        const StatusIcon = config.Icon;
                        return (
                            <li key={request._id}>
                                <Link className="scr-row" to={`/staff/slot-changes/${request._id}`} state={{ from: pathname + search }}>
                                    <span className="scr-copy">
                                        <strong>{request.student?.fullName ?? "Student unavailable"}</strong>
                                        <small>
                                            {[request.student?.studentId, request.course?.canonicalCode, request.course?.title].filter(Boolean).join(" · ")}
                                            {request.preferenceNote ? ` · ${request.preferenceNote}` : ""}
                                        </small>
                                    </span>
                                    <span className="scr-meta">
                                        <span className={config.badgeClass}><StatusIcon size={14} aria-hidden="true" /> {config.label}</span>
                                        <span className="badge">{SLOT_TYPE_LABELS[request.slotType] ?? request.slotType}</span>
                                    </span>
                                    <span className="scr-date">{dateTime.format(new Date(request.createdAt))}</span>
                                    <ChevronRight size={16} aria-hidden="true" />
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
