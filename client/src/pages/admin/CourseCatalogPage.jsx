import { Link, useNavigate } from "react-router-dom";
import { BookOpen, FileUp, Plus } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import { COURSE_TYPE_LABELS, MAJOR_SCOPE_LABELS, SEASONS } from "./adminShared.js";
import "./Admin.css";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";

const FILTER_KEYS = ["courseType", "majorScope", "offeringSeason", "status"];

// The API returns the whole catalogue, so search and filters run on it here.
function matches(course, { q, courseType, majorScope, offeringSeason, status }) {
    const text = q?.toLowerCase();
    if (text && ![course.canonicalCode, course.title].some((value) => value?.toLowerCase().includes(text))) return false;
    if (courseType && course.courseType !== courseType) return false;
    if (majorScope && course.majorScope !== majorScope) return false;
    if (offeringSeason && course.offeringSeason !== offeringSeason) return false;
    if (status && course.isActive !== (status === "active")) return false;
    return true;
}

function courseCount(count, hasFilters) {
    return `${count} ${count === 1 ? "course" : "courses"}${hasFilters ? " match" : ""}`;
}

export default function CourseCatalogPage() {
    const navigate = useNavigate();
    const [notice, clearNotice] = useLocationNotice();
    const query = useListQuery({
        filterKeys: FILTER_KEYS,
        load: async (params, signal) => {
            const { data } = await axiosClient.get("/courses", { signal });
            return data.courses
                .filter((course) => matches(course, params))
                .sort((a, b) => a.canonicalCode.localeCompare(b.canonicalCode));
        },
    });
    const { filters, rows } = query;
    const hasFilters = query.activeCount > 0;
    const setter = (key) => (value) => query.setFilter(key, value);

    const addCourse = <Link className="btn btn-primary" to="/admin/courses/new"><Plus size={16} aria-hidden="true" /> Add course</Link>;
    const resultLabel = query.initialLoading ? "Loading..." : query.refreshing ? "Updating..." : rows ? courseCount(rows.length, hasFilters) : "";

    return (
        <div>
            <WorkspaceHeader
                workspace="academicSetup"
                title="Course catalogue"
                actions={<>
                    <Link className="btn btn-outline-primary" to="/admin/courses/import"><FileUp size={16} aria-hidden="true" /> Import CSV</Link>
                    {addCourse}
                </>}
            />
            {notice && <Alert tone="success" onDismiss={clearNotice}>{notice}</Alert>}

            <ListToolbar query={query} searchLabel="Search by code or name" resultLabel={resultLabel}>
                <FilterSelect label="Type" value={filters.courseType} onChange={setter("courseType")}>
                    <option value="">All types</option>
                    {Object.entries(COURSE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </FilterSelect>
                <FilterSelect label="Major" value={filters.majorScope} onChange={setter("majorScope")}>
                    <option value="">All majors</option>
                    {Object.entries(MAJOR_SCOPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </FilterSelect>
                <FilterSelect label="Season" value={filters.offeringSeason} onChange={setter("offeringSeason")}>
                    <option value="">All seasons</option>
                    <option value="Any">Any season</option>
                    {SEASONS.map((season) => <option key={season} value={season}>{season}</option>)}
                </FilterSelect>
                <FilterSelect label="Status" value={filters.status} onChange={setter("status")}>
                    <option value="">All statuses</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                </FilterSelect>
            </ListToolbar>

            {query.error && rows && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>
                    {query.error} The results below may be out of date.
                </Alert>
            )}

            {query.initialLoading ? (
                <LoadingState label="Loading course catalogue..." />
            ) : !rows ? (
                <ErrorState message={query.error} onRetry={query.retry} />
            ) : rows.length === 0 ? (
                <div className="card">
                    {hasFilters
                        ? <EmptyState icon={BookOpen} title="No courses match these filters" description="Change your search, or use Clear filters above the list." />
                        : <EmptyState icon={BookOpen} title="The catalogue is empty" description="Add a course, or import several from a CSV file." action={addCourse} />}
                </div>
            ) : (
                <div className={`card admin-list-wrap ${query.refreshing ? "is-refreshing" : ""}`} aria-busy={query.refreshing}>
                    <table className="table admin-list">
                        <thead>
                            <tr>
                                <th scope="col">Course</th>
                                <th scope="col">Type</th>
                                <th scope="col">Major</th>
                                <th scope="col">Semester</th>
                                <th scope="col">Season</th>
                                <th scope="col">Credits</th>
                                <th scope="col">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((course) => {
                                const to = `/admin/courses/${course._id}${query.search}`;
                                return (
                                    <tr className="admin-row" key={course._id} onClick={(event) => { if (!event.target.closest("a")) navigate(to); }}>
                                        <td>
                                            <Link className="admin-row-link" to={to}>{course.canonicalCode}</Link>
                                            <small>{course.title}</small>
                                        </td>
                                        <td>{COURSE_TYPE_LABELS[course.courseType] ?? course.courseType}</td>
                                        <td className="admin-nowrap">{MAJOR_SCOPE_LABELS[course.majorScope] ?? course.majorScope}</td>
                                        <td>{course.recommendedSemester}</td>
                                        <td>{course.offeringSeason}</td>
                                        <td>{course.creditHours}</td>
                                        <td><span className={`badge ${course.isActive ? "badge-success" : "badge-warning"}`}>{course.isActive ? "Active" : "Inactive"}</span></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
