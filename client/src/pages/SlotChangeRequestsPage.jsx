import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronRight, Clock, CheckCircle2, XCircle, MinusCircle } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import useListQuery from "../hooks/useListQuery.js";
import ListToolbar, { FilterSelect, FilterDate } from "../components/patterns/ListToolbar.jsx";
import WorkspaceHeader from "../components/patterns/WorkspaceHeader.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../components/ui";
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
    const location = useLocation();
    const isAdvisor = user.permissionRole === "advisor";

    const query = useListQuery({
        filterKeys: ["status", "slotType", "advisorId", "courseId", "dateFrom", "dateTo"],
        load: async (params, signal) => (await axiosClient.get("/overrides/list", { params, signal })).data.overrides || [],
    });
    const { filters, rows } = query;
    const count = rows?.length ?? 0;

    const [advisors, setAdvisors] = useState([]);
    const [courses, setCourses] = useState([]);
    useEffect(() => {
        const controller = new AbortController();
        axiosClient.get("/overrides/list", { params: {}, signal: controller.signal })
            .then(({ data }) => {
                const items = data.overrides || [];
                const advisorMap = new Map();
                const courseMap = new Map();
                for (const item of items) {
                    if (item.advisor?._id) advisorMap.set(item.advisor._id, item.advisor.fullName);
                    if (item.course?._id) courseMap.set(item.course._id, item.course.canonicalCode);
                }
                setAdvisors([...advisorMap].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)));
                setCourses([...courseMap].map(([id, code]) => ({ id, code })).sort((a, b) => a.code.localeCompare(b.code)));
            })
            .catch(() => {});
        return () => controller.abort();
    }, []);

    return (
        <section className="scr-page">
            <WorkspaceHeader
                workspace="requests"
                title="Slot-change requests"
                description={isAdvisor ? "Requests from your assigned advising students." : "Every advising student's slot-change requests."}
            />

            <ListToolbar query={query} searchLabel="Search by student name, ID, email or course" resultLabel={query.refreshing ? "Updating..." : `${count} request${count !== 1 ? "s" : ""}`}>
                <FilterSelect label="Status" value={filters.status} onChange={(value) => query.setFilter("status", value)}>
                    <option value="">All statuses</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="withdrawn">Withdrawn</option>
                </FilterSelect>
                <FilterSelect label="Component" value={filters.slotType} onChange={(value) => query.setFilter("slotType", value)}>
                    <option value="">All components</option>
                    <option value="lecture">Lecture</option>
                    <option value="tutorial">Tutorial</option>
                    <option value="lab">Lab</option>
                </FilterSelect>
                {user.permissionRole === "coordinator" && (
                    <FilterSelect label="Advisor" value={filters.advisorId} onChange={(value) => query.setFilter("advisorId", value)}>
                        <option value="">All advisors</option>
                        {advisors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </FilterSelect>
                )}
                <FilterSelect label="Course" value={filters.courseId} onChange={(value) => query.setFilter("courseId", value)}>
                    <option value="">All courses</option>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
                </FilterSelect>
                <FilterDate label="From date" value={filters.dateFrom} max={filters.dateTo || undefined} onChange={(value) => query.setFilter("dateFrom", value)} />
                <FilterDate label="To date" value={filters.dateTo} min={filters.dateFrom || undefined} onChange={(value) => query.setFilter("dateTo", value)} />
            </ListToolbar>

            {query.error && (rows
                ? <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>{query.error} Results may be out of date.</Alert>
                : <ErrorState message={query.error} onRetry={query.retry} />
            )}

            {query.initialLoading ? <LoadingState label="Loading slot-change requests..." /> : rows && (
                rows.length === 0 ? (
                    <EmptyState
                        title={query.activeCount ? "No requests match these filters" : "No slot-change requests yet"}
                        description={query.activeCount
                            ? "Try changing the filters or clearing them."
                            : isAdvisor
                                ? "None of your assigned students have submitted slot-change requests."
                                : "No slot-change requests have been submitted yet."
                        }
                    />
                ) : (
                    <ul className={`card scr-list${query.refreshing ? " is-refreshing" : ""}`} aria-busy={query.refreshing}>
                        {rows.map((request) => {
                            const config = STATUS_CONFIG[request.status] || STATUS_CONFIG.pending;
                            const StatusIcon = config.Icon;
                            return (
                                <li key={request._id}>
                                    <Link className="scr-row" to={`/staff/slot-changes/${request._id}`} state={{ from: location.pathname + location.search }}>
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
                )
            )}
        </section>
    );
}
