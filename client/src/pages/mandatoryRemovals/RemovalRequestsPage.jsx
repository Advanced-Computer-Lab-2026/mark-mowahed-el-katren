import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FileMinus2 } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import { Alert, Button, EmptyState, ErrorState, FormField, LoadingState } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import {
    RemovalStatusBadge,
    STATUS_FILTER_OPTIONS,
    basisLabel,
    formatDateTime,
    formatTerm,
} from "./mandatoryRemovalsShared.jsx";
import "./MandatoryRemovals.css";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";

const FILTER_KEYS = ["advisor", "status", "submittedFrom", "submittedTo", "page"];

/**
 * Reqs 65-68: Coordinator queue of mandatory-course removal requests.
 * Pending requests appear first; search and filters live in the URL.
 */
export default function RemovalRequestsPage() {
    const navigate = useNavigate();
    const [advisors, setAdvisors] = useState([]);

    const query = useListQuery({
        filterKeys: FILTER_KEYS,
        pageKey: "page",
        load: async ({ q, ...params }, signal) => {
            const { data } = await axiosClient.get("/mandatory-removals", {
                params: { ...params, ...(q ? { q } : {}) },
                signal,
            });
            return data;
        },
    });

    // Fetch advisor choices once from the unfiltered endpoint so filter options do not shrink.
    useEffect(() => {
        const controller = new AbortController();
        axiosClient
            .get("/advisors", { signal: controller.signal })
            .then(({ data }) => {
                const sorted = [...(data.advisors ?? [])].sort((a, b) => a.fullName.localeCompare(b.fullName));
                setAdvisors(sorted);
            })
            .catch(() => {
                // Keep "All advisors" if lookup fails; the request list itself reports load errors.
            });
        return () => controller.abort();
    }, []);

    const list = query.rows;
    const records = list?.records ?? [];
    const pagination = list?.pagination;
    const resultLabel = query.initialLoading
        ? "Loading..."
        : query.refreshing
            ? "Updating..."
            : list
                ? `${pagination.total} ${pagination.total === 1 ? "request" : "requests"} (${list.counts?.pending ?? 0} pending)`
                : "";

    function openRow(event, id) {
        if (event.target.closest("a, button")) return;
        navigate(`/coordinator/removal-requests/${id}${query.search}`);
    }

    return (
        <section className="mr-page">
            <WorkspaceHeader
                workspace="requests"
                title="Mandatory-course removal requests"
                description="Pending requests appear first. Submission dates use whole days in Africa/Cairo."
            />

            <ListToolbar
                query={query}
                searchLabel="Search by student ID, course code, advisor name or GUC email"
                resultLabel={resultLabel}
            >
                <FilterSelect
                    label="Advisor"
                    value={query.filters.advisor}
                    onChange={(value) => query.setFilter("advisor", value)}
                >
                    <option value="">All advisors</option>
                    {advisors.map((advisor) => (
                        <option key={advisor._id} value={advisor._id}>
                            {advisor.fullName}
                        </option>
                    ))}
                    {query.filters.advisor && !advisors.some((advisor) => advisor._id === query.filters.advisor) && (
                        <option value={query.filters.advisor}>Selected advisor</option>
                    )}
                </FilterSelect>

                <FilterSelect
                    label="Status"
                    value={query.filters.status}
                    onChange={(value) => query.setFilter("status", value)}
                >
                    <option value="">All statuses</option>
                    {STATUS_FILTER_OPTIONS.map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                    ))}
                </FilterSelect>

                <FormField label="Submitted from">
                    <input
                        type="date"
                        value={query.filters.submittedFrom}
                        onChange={(event) => query.setFilter("submittedFrom", event.target.value)}
                    />
                </FormField>

                <FormField label="Submitted to">
                    <input
                        type="date"
                        value={query.filters.submittedTo}
                        onChange={(event) => query.setFilter("submittedTo", event.target.value)}
                    />
                </FormField>
            </ListToolbar>

            {query.error && (list ? (
                <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>
                    {query.error} The displayed requests may be out of date.
                </Alert>
            ) : (
                <ErrorState message={query.error} onRetry={query.retry} />
            ))}

            {query.initialLoading ? (
                <LoadingState label="Loading mandatory-course removal requests..." />
            ) : list && (
                <div className={`card mr-table-wrap ${query.refreshing ? "is-refreshing" : ""}`} aria-busy={query.refreshing}>
                    {records.length === 0 ? (
                        query.activeCount > 0 ? (
                            <EmptyState
                                icon={FileMinus2}
                                title="No removal requests match these filters"
                                description="Change your search, or use Clear filters above the list."
                            />
                        ) : (
                            <EmptyState
                                icon={FileMinus2}
                                title="No mandatory-course removal requests yet"
                                description="Removal requests submitted by advisors will appear here for review."
                            />
                        )
                    ) : (
                        <>
                            <table className="table mr-table">
                                <thead>
                                    <tr>
                                        <th scope="col">Course</th>
                                        <th scope="col">Student</th>
                                        <th scope="col">Term</th>
                                        <th scope="col">Reason case</th>
                                        <th scope="col">Advisor</th>
                                        <th scope="col">Status</th>
                                        <th scope="col">Submitted</th>
                                        <th scope="col"><span className="sr-only">Action</span></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {records.map((request) => {
                                        const detailPath = `/coordinator/removal-requests/${request.id}${query.search}`;
                                        return (
                                            <tr className="mr-row" key={request.id} onClick={(event) => openRow(event, request.id)}>
                                                <td>
                                                    <Link className="mr-row-link" to={detailPath}>
                                                        {request.course?.canonicalCode}
                                                    </Link>
                                                    <span className="mr-cell-meta">{request.course?.title}</span>
                                                </td>
                                                <td>
                                                    {request.student?.fullName}
                                                    <span className="mr-cell-meta">{request.student?.studentId || "No ID"}</span>
                                                </td>
                                                <td>{formatTerm(request.academicTerm)}</td>
                                                <td>
                                                    {request.reasonCategoryLabel}
                                                    <span className="mr-cell-meta">{basisLabel(request.mandatoryBasis)}</span>
                                                </td>
                                                <td>
                                                    {request.advisor?.fullName}
                                                    <span className="mr-cell-meta">{request.advisor?.email}</span>
                                                </td>
                                                <td><RemovalStatusBadge status={request.status} /></td>
                                                <td>{formatDateTime(request.createdAt)}</td>
                                                <td>
                                                    <Link className="btn btn-sm" to={detailPath}>
                                                        {request.canDecide ? "Review request" : "View details"}
                                                    </Link>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>

                            <footer className="mr-pagination">
                                <span className="mr-pagination-count">
                                    Page {pagination.page} of {pagination.totalPages} · {pagination.total} {pagination.total === 1 ? "record" : "records"}
                                </span>
                                <div className="mr-pagination-actions">
                                    <Button
                                        disabled={query.refreshing || pagination.page <= 1}
                                        onClick={() => query.setFilter("page", String(pagination.page - 1))}
                                    >
                                        Previous
                                    </Button>
                                    <Button
                                        disabled={query.refreshing || pagination.page >= pagination.totalPages}
                                        onClick={() => query.setFilter("page", String(pagination.page + 1))}
                                    >
                                        Next
                                    </Button>
                                </div>
                            </footer>
                        </>
                    )}
                </div>
            )}
        </section>
    );
}
