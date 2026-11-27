import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LayoutGrid, Plus } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import StatusBadge from "./StatusBadge.jsx";
import { BASE_PATH, SEMESTERS, courseCode, formatDate, formatTerm, groupName, sortByCourse, sortGroups } from "./scheduleGroupsShared.js";
import "./ScheduleGroups.css";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";

const FILTER_KEYS = ["academicTermId", "major", "semester", "status"];

// The API has no text search, so the text is matched here against the rows for the chosen filters.
function matchesSearch(group, text) {
    if (!text) return true;
    const courses = group.entries.flatMap(({ offering }) => [offering?.course?.canonicalCode, offering?.course?.title]);
    return [`group ${group.groupNumber}`, group.major, ...courses].some((value) => value?.toLowerCase().includes(text));
}

function groupCount(count, hasFilters) {
    return `${count} ${count === 1 ? "group" : "groups"}${hasFilters ? " match" : ""}`;
}

export default function ScheduleGroupListPage() {
    const navigate = useNavigate();
    const [terms, setTerms] = useState([]);
    const [notice, clearNotice] = useLocationNotice();

    const query = useListQuery({
        filterKeys: FILTER_KEYS,
        load: async ({ q, ...filters }, signal) => {
            const { data } = await axiosClient.get("/schedule-groups", { params: filters, signal });
            return sortGroups(data.groups.filter((group) => matchesSearch(group, q?.toLowerCase())));
        },
    });
    const { filters, rows } = query;
    const hasFilters = query.activeCount > 0;

    useEffect(() => {
        const controller = new AbortController();
        axiosClient.get("/schedule-groups/options", { signal: controller.signal })
            .then(({ data }) => setTerms(data.terms))
            .catch(() => {
                // The filter keeps its "All terms" choice; the list itself reports any failure.
            });
        return () => controller.abort();
    }, []);

    function setter(key) {
        return (value) => query.setFilter(key, value);
    }

    function openFromRow(event, id) {
        if (event.target.closest("a, button")) return;
        navigate(`${BASE_PATH}/${id}${query.search}`);
    }

    const newGroupLink = (
        <Link className="btn btn-primary" to={`${BASE_PATH}/new${query.search}`}>
            <Plus size={16} aria-hidden="true" /> New schedule group
        </Link>
    );
    const resultLabel = query.initialLoading ? "Loading..." : query.refreshing ? "Updating..." : rows ? groupCount(rows.length, hasFilters) : "";

    return (
        <div>
            <WorkspaceHeader workspace="administration" title="Schedule groups" actions={newGroupLink} />
            {notice && <Alert tone="success" onDismiss={clearNotice}>{notice}</Alert>}

            <ListToolbar query={query} searchLabel="Search by course or group number" resultLabel={resultLabel}>
                <FilterSelect label="Term" value={filters.academicTermId} onChange={setter("academicTermId")}>
                    <option value="">All terms</option>
                    {terms.map((term) => <option key={term._id} value={term._id}>{formatTerm(term)}</option>)}
                </FilterSelect>
                <FilterSelect label="Major" value={filters.major} onChange={setter("major")}>
                    <option value="">All majors</option>
                    <option value="CS">CS</option>
                    <option value="DMET">DMET</option>
                    <option value="none">No major</option>
                </FilterSelect>
                <FilterSelect label="Semester" value={filters.semester} onChange={setter("semester")}>
                    <option value="">All semesters</option>
                    {SEMESTERS.map((semester) => <option key={semester} value={semester}>Semester {semester}</option>)}
                </FilterSelect>
                <FilterSelect label="Status" value={filters.status} onChange={setter("status")}>
                    <option value="">All statuses</option>
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                </FilterSelect>
            </ListToolbar>

            {query.error && rows && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>
                    {query.error} The results below may be out of date.
                </Alert>
            )}

            {query.initialLoading ? (
                <LoadingState label="Loading schedule groups..." />
            ) : !rows ? (
                <ErrorState message={query.error} onRetry={query.retry} />
            ) : rows.length === 0 ? (
                <div className="card">
                    {hasFilters
                        ? <EmptyState icon={LayoutGrid} title="No schedule groups match these filters" description="Change your search, or use Clear filters above the list." />
                        : <EmptyState icon={LayoutGrid} title="There are no schedule groups yet" description="A group sets the weekly schedule for normal students in one major and semester." action={newGroupLink} />}
                </div>
            ) : (
                <div className={`card group-table-wrap ${query.refreshing ? "is-refreshing" : ""}`} aria-busy={query.refreshing}>
                    <table className="table group-table">
                        <thead>
                            <tr>
                                <th scope="col">Group</th>
                                <th scope="col">Term</th>
                                <th scope="col">Courses</th>
                                <th scope="col">Students</th>
                                <th scope="col">Status</th>
                                <th scope="col">Last updated</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((group) => (
                                <tr className="group-row" key={group._id} onClick={(event) => openFromRow(event, group._id)}>
                                    <td>
                                        <Link className="group-link" to={`${BASE_PATH}/${group._id}${query.search}`}>{groupName(group)}</Link>
                                    </td>
                                    <td>{formatTerm(group.academicTerm)}</td>
                                    <td>{group.entries.length > 0 ? sortByCourse(group.entries.map(({ offering }) => offering)).map(courseCode).join(", ") : <span className="muted">None yet</span>}</td>
                                    <td>{group.assignedCount > 0 ? group.assignedCount : <span className="muted">None</span>}</td>
                                    <td><StatusBadge status={group.status} /></td>
                                    <td className="group-updated">{formatDate(group.updatedAt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
