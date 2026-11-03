import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal, Users, X } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import "./AdminPages.css";
import "./AdvisorPages.css";
import "./StudentDirectory.css";

const EMPTY_FILTERS = {
    q: "",
    studentType: "",
    advisor: "",
    major: "",
    currentSemester: "",
    academicStanding: "",
    workflowStatus: "",
    blockingStep: "",
    accountStatus: "",
};

const WORKFLOW_STATUSES = [
    "Not Started",
    "Schedule Assigned",
    "Swap Request Open",
    "Swap Completed",
    "Swap Withdrawn",
    "Swap Expired",
    "Draft",
    "Ready for Student Review",
    "Change Request Pending",
    "Pending Approval",
    "Awaiting Payment Choice",
    "Awaiting Payment",
    "Awaiting Installment Confirmation",
    "Deferred to Next Installment",
    "Ready to Process",
    "Processed",
    "Reopened",
];

function requestError(error, fallback) {
    if (!error.response) return "We could not reach the server. Please try again.";
    return error.response.data?.message || fallback;
}

function formatDate(value) {
    if (!value) return "Not recorded";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not recorded";
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function readFilters(searchParams) {
    return Object.fromEntries(
        Object.keys(EMPTY_FILTERS).map((key) => [key, searchParams.get(key) || ""])
    );
}

function workflowBadgeClass(status) {
    if (["Processed", "Schedule Assigned", "Swap Completed"].includes(status)) return "badge badge-success";
    if (["Change Request Pending", "Swap Request Open", "Pending Approval"].includes(status)) return "badge badge-warning";
    return "badge badge-accent";
}

function buildApiParams(searchParams) {
    return Object.fromEntries([...searchParams.entries()].filter(([, value]) => value));
}

export default function StudentDirectoryPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const queryKey = searchParams.toString();
    const [filters, setFilters] = useState(() => readFilters(searchParams));
    const [students, setStudents] = useState([]);
    const [advisorOptions, setAdvisorOptions] = useState([]);
    const [blockingStepOptions, setBlockingStepOptions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        setFilters(readFilters(new URLSearchParams(queryKey)));
    }, [queryKey]);

    useEffect(() => {
        let cancelled = false;

        async function loadStudents() {
            setLoading(true);
            setError("");
            try {
                const params = buildApiParams(new URLSearchParams(queryKey));
                const requests = [axiosClient.get("/students", { params })];
                if (Object.keys(params).length > 0) {
                    requests.push(axiosClient.get("/students"));
                }

                const [filteredResponse, allResponse] = await Promise.all(requests);
                if (cancelled) return;

                const rows = filteredResponse.data.students || [];
                const allRows = (allResponse || filteredResponse).data.students || [];
                setStudents(rows);

                const advisors = new Map();
                const blockingSteps = new Set();
                for (const student of allRows) {
                    if (student.advisor) advisors.set(student.advisor._id, student.advisor);
                    if (student.blockingStep) blockingSteps.add(student.blockingStep);
                }
                setAdvisorOptions([...advisors.values()].sort((a, b) => a.fullName.localeCompare(b.fullName)));
                setBlockingStepOptions([...blockingSteps].sort((a, b) => a.localeCompare(b)));
            } catch (requestFailure) {
                if (!cancelled) {
                    setStudents([]);
                    setError(requestError(requestFailure, "We could not load the student directory."));
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadStudents();
        return () => { cancelled = true; };
    }, [queryKey]);

    const activeFilterCount = useMemo(
        () => Object.entries(buildApiParams(searchParams)).filter(([key]) => key !== "q").length,
        [queryKey]
    );
    const hasDraftFilters = Object.values(filters).some((value) => value.trim() !== "");

    function updateFilter(event) {
        const { name, value } = event.target;
        setFilters((current) => ({ ...current, [name]: value }));
    }

    function applyFilters(event) {
        event.preventDefault();
        const next = new URLSearchParams();
        for (const [key, value] of Object.entries(filters)) {
            const normalized = value.trim();
            if (normalized) next.set(key, normalized);
        }
        setSearchParams(next);
    }

    function clearFilters() {
        setFilters(EMPTY_FILTERS);
        setSearchParams({});
    }

    return (
        <div className="admin-page student-directory-page">
            <header className="page-title-row">
                <div>
                    <span className="eyebrow">Student records</span>
                    <h1>Student directory</h1>
                    <p>Search student records and review their current scheduling workflow.</p>
                </div>
                <span className="student-directory-total"><Users size={16} /> {students.length} matching {students.length === 1 ? "student" : "students"}</span>
            </header>

            <section className="card admin-panel student-filter-panel" aria-labelledby="student-filter-heading">
                <div className="admin-panel-heading">
                    <div>
                        <h2 id="student-filter-heading"><SlidersHorizontal size={17} /> Search and filters</h2>
                        <p>Combine any filters to narrow the directory.</p>
                    </div>
                    {activeFilterCount > 0 && <span className="badge badge-accent">{activeFilterCount} active {activeFilterCount === 1 ? "filter" : "filters"}</span>}
                </div>

                <form className="student-filter-form" onSubmit={applyFilters}>
                    <label className="student-search-field" htmlFor="student-search">
                        <span>Search students</span>
                        <span className="student-search-control">
                            <Search size={17} aria-hidden="true" />
                            <input
                                id="student-search"
                                name="q"
                                type="search"
                                value={filters.q}
                                onChange={updateFilter}
                                maxLength={100}
                                placeholder="Name, student ID, or GUC email"
                            />
                        </span>
                    </label>

                    <div className="student-filter-grid">
                        <label className="student-filter-field">
                            <span>Student type</span>
                            <select name="studentType" value={filters.studentType} onChange={updateFilter}>
                                <option value="">All student types</option>
                                <option value="normal">Normal student</option>
                                <option value="advising">Advising student</option>
                            </select>
                        </label>
                        <label className="student-filter-field">
                            <span>Assigned advisor</span>
                            <select name="advisor" value={filters.advisor} onChange={updateFilter}>
                                <option value="">All advisors</option>
                                <option value="none">No advisor assigned</option>
                                {advisorOptions.map((advisor) => <option key={advisor._id} value={advisor._id}>{advisor.fullName}</option>)}
                            </select>
                        </label>
                        <label className="student-filter-field">
                            <span>Major</span>
                            <select name="major" value={filters.major} onChange={updateFilter}>
                                <option value="">All majors</option>
                                <option value="CS">Computer Science</option>
                                <option value="DMET">Digital Media Engineering</option>
                                <option value="none">Undeclared</option>
                            </select>
                        </label>
                        <label className="student-filter-field">
                            <span>Current semester</span>
                            <select name="currentSemester" value={filters.currentSemester} onChange={updateFilter}>
                                <option value="">All semesters</option>
                                {Array.from({ length: 10 }, (_, index) => index + 1).map((semester) => (
                                    <option key={semester} value={semester}>Semester {semester}</option>
                                ))}
                            </select>
                        </label>
                        <label className="student-filter-field">
                            <span>Academic standing</span>
                            <select name="academicStanding" value={filters.academicStanding} onChange={updateFilter}>
                                <option value="">All standings</option>
                                <option value="Good Academic Standing">Good Academic Standing</option>
                                <option value="Probation">Probation</option>
                            </select>
                        </label>
                        <label className="student-filter-field">
                            <span>Workflow status</span>
                            <select name="workflowStatus" value={filters.workflowStatus} onChange={updateFilter}>
                                <option value="">All workflow statuses</option>
                                {WORKFLOW_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                            </select>
                        </label>
                        <label className="student-filter-field">
                            <span>Blocking step</span>
                            <select name="blockingStep" value={filters.blockingStep} onChange={updateFilter}>
                                <option value="">All blocking steps</option>
                                {blockingStepOptions.map((step) => <option key={step} value={step}>{step}</option>)}
                            </select>
                        </label>
                        <label className="student-filter-field">
                            <span>Account status</span>
                            <select name="accountStatus" value={filters.accountStatus} onChange={updateFilter}>
                                <option value="">All account statuses</option>
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                            </select>
                        </label>
                    </div>

                    <div className="student-filter-actions">
                        <button className="btn btn-primary" type="submit"><Search size={16} /> Apply search and filters</button>
                        <button className="btn btn-outline-primary" type="button" onClick={clearFilters} disabled={!queryKey && !hasDraftFilters}>
                            <X size={16} /> Clear all
                        </button>
                    </div>
                </form>
            </section>

            <section className="card admin-panel student-results-panel" aria-label="Student search results">
                {error && <div className="student-directory-alert" role="alert">{error}</div>}
                {loading ? (
                    <div className="state" role="status">Loading student records...</div>
                ) : students.length === 0 ? (
                    <div className="admin-empty">
                        <Users size={24} />
                        <strong>No students match these criteria</strong>
                        <span>Adjust your search or clear some filters to see more students.</span>
                    </div>
                ) : (
                    <div className="admin-table-wrap">
                        <table className="table admin-table student-directory-table">
                            <thead>
                                <tr>
                                    <th>Student</th>
                                    <th>Type</th>
                                    <th>Major / semester</th>
                                    <th>Assigned advisor</th>
                                    <th>Standing</th>
                                    <th>Workflow</th>
                                    <th>Blocking step</th>
                                    <th>Last updated</th>
                                    <th>Account</th>
                                </tr>
                            </thead>
                            <tbody>
                                {students.map((student) => (
                                    <tr key={student._id}>
                                        <td>
                                            <Link className="student-directory-link" to={`/staff/students/${student._id}${locationSearch(queryKey)}`}>
                                                <strong>{student.fullName}</strong>
                                                <span>{student.studentId || "No student ID"} · {student.email}</span>
                                            </Link>
                                        </td>
                                        <td><span className="badge">{student.studentType === "advising" ? "Advising" : "Normal"}</span></td>
                                        <td>{student.major || "Undeclared"}<span className="student-cell-secondary">Semester {student.currentSemester}</span></td>
                                        <td>{student.advisor ? student.advisor.fullName : <span className="muted">Not assigned</span>}</td>
                                        <td>{student.academicStanding}</td>
                                        <td><span className={workflowBadgeClass(student.workflowStatus)}>{student.workflowStatus}</span></td>
                                        <td className="student-blocking-step">{student.blockingStep}</td>
                                        <td>{formatDate(student.lastUpdatedAt)}</td>
                                        <td><span className={student.isActive ? "badge badge-success" : "badge badge-danger-soft"}>{student.isActive ? "Active" : "Inactive"}</span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}

function locationSearch(query) {
    return query ? `?${query}` : "";
}
