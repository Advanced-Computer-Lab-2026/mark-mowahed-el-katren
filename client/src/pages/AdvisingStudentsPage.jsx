import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Search, UserRound, Users, X } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import {
    REQUEST_TYPE_LABELS,
    SCHEDULE_STATUS_LABELS,
    formatDateTime,
    initials,
    workflowBadgeClass,
} from "./advisingStudentsShared.js";
import "./AdvisingStudents.css";

const SEARCH_DEBOUNCE_MS = 300;
const FILTER_KEYS = ["advisor", "major", "reason", "scheduleStatus", "pendingRequestType"];

const MAJOR_OPTIONS = [
    { value: "CS", label: "CS" },
    { value: "DMET", label: "DMET" },
    { value: "none", label: "Undeclared" },
];

const REASON_OPTIONS = [
    { value: "probation", label: "Probation" },
    { value: "transfer", label: "Transfer" },
    { value: "undeclared_major", label: "Undeclared major" },
    { value: "unattended", label: "Unattended courses" },
    { value: "failed_season", label: "More than two failed courses in a season" },
];

const SCHEDULE_STATUS_OPTIONS = Object.entries(SCHEDULE_STATUS_LABELS).map(([value, label]) => ({ value, label }));
const REQUEST_TYPE_OPTIONS = Object.entries(REQUEST_TYPE_LABELS).map(([value, label]) => ({ value, label }));

function FilterSelect({ id, label, value, onChange, children }) {
    return (
        <label className="advising-field" htmlFor={id}>
            {label}
            <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
                {children}
            </select>
        </label>
    );
}

export default function AdvisingStudentsPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const [students, setStudents] = useState([]);
    const [advisors, setAdvisors] = useState(() => new Map());
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    const queryParam = searchParams.get("q") ?? "";
    const [searchText, setSearchText] = useState(queryParam);
    const lastPushedQuery = useRef(queryParam);

    const filterValues = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) ?? ""]));
    const activeCount = FILTER_KEYS.filter((key) => filterValues[key]).length + (queryParam ? 1 : 0);
    const queryString = searchParams.toString();

    function updateParams(changes) {
        const next = new URLSearchParams(searchParams);
        for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
        }
        setSearchParams(next, { replace: true });
    }

    // Req 51: search as you type, without a request on every keystroke.
    useEffect(() => {
        const trimmed = searchText.trim();
        if (trimmed === queryParam) return undefined;
        const timer = setTimeout(() => {
            lastPushedQuery.current = trimmed;
            updateParams({ q: trimmed });
        }, SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchText]);

    // The URL changed from outside (back link, clear filters): mirror it in the box.
    useEffect(() => {
        if (queryParam !== lastPushedQuery.current) {
            lastPushedQuery.current = queryParam;
            setSearchText(queryParam);
        }
    }, [queryParam]);

    useEffect(() => {
        let cancelled = false;

        async function load() {
            setLoading(true);
            setError("");
            try {
                const params = {};
                for (const key of ["q", ...FILTER_KEYS]) {
                    const value = searchParams.get(key);
                    if (value) params[key] = value;
                }
                const { data } = await axiosClient.get("/advising-students", { params });
                if (cancelled) return;
                setStudents(data.students);
                // Remember every advisor seen so the Advisor filter keeps its options while filtered.
                setAdvisors((current) => {
                    const next = new Map(current);
                    for (const row of data.students) {
                        if (row.advisor) next.set(row.advisor._id, row.advisor.fullName);
                    }
                    return next;
                });
            } catch (requestError) {
                if (cancelled) return;
                setStudents([]);
                setError(requestError.response?.data?.message || "Could not load advising students.");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        load();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [queryString, reloadKey]);

    function clearAll() {
        lastPushedQuery.current = "";
        setSearchText("");
        setSearchParams(new URLSearchParams(), { replace: true });
    }

    function openStudent(id) {
        navigate(`/advisor/students/${id}`, { state: { from: location.search } });
    }

    function handleRowClick(event, id) {
        if (event.target.closest("a, button")) return;
        openStudent(id);
    }

    const advisorId = filterValues.advisor;
    const otherAdvisors = [...advisors].filter(([id]) => id !== user._id).sort((a, b) => a[1].localeCompare(b[1]));
    const selectedAdvisorMissing = advisorId && !["me", "none"].includes(advisorId) && !advisors.has(advisorId);
    const myStudentsOnly = advisorId === "me";

    return (
        <section className="advising-page">
            <header className="advising-heading">
                <div>
                    <span className="advising-eyebrow">Advising</span>
                    <h1>Advising students</h1>
                    <p>Review every advising student, including those assigned to other advisors. Search, filter and open a student for details.</p>
                </div>
            </header>

            <div className="card advising-toolbar">
                <div className="advising-search" role="search">
                    <Search size={16} aria-hidden="true" />
                    <input
                        type="search"
                        aria-label="Search by student ID, name or email"
                        placeholder="Search by student ID, name or email"
                        maxLength={100}
                        value={searchText}
                        onChange={(event) => setSearchText(event.target.value)}
                    />
                    {searchText && (
                        <button className="advising-search-clear" type="button" aria-label="Clear search" onClick={() => setSearchText("")}>
                            <X size={16} />
                        </button>
                    )}
                </div>

                <div className="advising-filters">
                    <FilterSelect id="filter-advisor" label="Advisor" value={advisorId} onChange={(value) => updateParams({ advisor: value })}>
                        <option value="">All advisors</option>
                        <option value="me">Me - My assigned students</option>
                        <option value="none">Unassigned</option>
                        {otherAdvisors.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                        {selectedAdvisorMissing && <option value={advisorId}>Selected advisor</option>}
                    </FilterSelect>
                    <FilterSelect id="filter-major" label="Major" value={filterValues.major} onChange={(value) => updateParams({ major: value })}>
                        <option value="">All majors</option>
                        {MAJOR_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </FilterSelect>
                    <FilterSelect id="filter-reason" label="Advising reason" value={filterValues.reason} onChange={(value) => updateParams({ reason: value })}>
                        <option value="">All reasons</option>
                        {REASON_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </FilterSelect>
                    <FilterSelect id="filter-schedule" label="Schedule status" value={filterValues.scheduleStatus} onChange={(value) => updateParams({ scheduleStatus: value })}>
                        <option value="">Any status</option>
                        {SCHEDULE_STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </FilterSelect>
                    <FilterSelect id="filter-request" label="Pending request type" value={filterValues.pendingRequestType} onChange={(value) => updateParams({ pendingRequestType: value })}>
                        <option value="">Any request type</option>
                        {REQUEST_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </FilterSelect>
                </div>

                <div className="advising-toolbar-actions">
                    <div className="advising-links">
                        <button
                            className="btn"
                            type="button"
                            aria-pressed={myStudentsOnly}
                            onClick={() => updateParams({ advisor: myStudentsOnly ? "" : "me" })}
                        >
                            <Users size={16} /> My assigned students
                        </button>
                        <button className="btn" type="button" onClick={clearAll} disabled={activeCount === 0}>
                            <X size={16} /> Clear filters{activeCount > 0 ? ` (${activeCount})` : ""}
                        </button>
                    </div>
                    <span className="advising-result-count" role="status" aria-live="polite">
                        {loading ? "Loading..." : error ? "" : `${students.length} ${students.length === 1 ? "student" : "students"}${activeCount > 0 ? " match your search and filters" : ""}`}
                    </span>
                </div>
            </div>

            {error && (
                <div className="advising-message advising-error" role="alert">
                    <span>{error}</span>
                    <button className="btn" type="button" onClick={() => setReloadKey((key) => key + 1)}>Try again</button>
                </div>
            )}

            {loading && students.length === 0 && !error ? (
                <div className="state" role="status">Loading advising students…</div>
            ) : !error && students.length === 0 ? (
                <div className="card advising-empty">
                    <UserRound size={28} aria-hidden="true" />
                    <p>{activeCount > 0 ? "No advising students match your search and filters." : "There are no advising students yet."}</p>
                    {activeCount > 0 && <button className="btn btn-outline-primary" type="button" onClick={clearAll}>Clear filters</button>}
                </div>
            ) : students.length > 0 && (
                <div className="card advising-table-wrap" aria-busy={loading}>
                    <table className="table advising-table">
                        <thead>
                            <tr>
                                <th scope="col">Student</th>
                                <th scope="col">Student ID</th>
                                <th scope="col">Major · Semester</th>
                                <th scope="col">Advisor</th>
                                <th scope="col">Advising reasons</th>
                                <th scope="col">Workflow status</th>
                                <th scope="col">Blocking step</th>
                                <th scope="col">Last update</th>
                            </tr>
                        </thead>
                        <tbody>
                            {students.map((row) => (
                                <tr className="advising-row" key={row._id} onClick={(event) => handleRowClick(event, row._id)}>
                                    <td>
                                        <div className="advising-person">
                                            <span className="advising-avatar" aria-hidden="true">{initials(row.fullName)}</span>
                                            <span className="advising-person-copy">
                                                <Link to={`/advisor/students/${row._id}`} state={{ from: location.search }}>{row.fullName}</Link>
                                                <small>{row.email}</small>
                                                {!row.isActive && <span className="badge badge-warning">Inactive</span>}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="mono">{row.studentId ?? "-"}</td>
                                    <td>{row.major ?? "Undeclared"} · Sem {row.currentSemester}</td>
                                    <td>
                                        {row.advisor ? (
                                            <span className="advising-person-copy">
                                                <span>{row.advisor._id === user._id ? `${row.advisor.fullName} (you)` : row.advisor.fullName}</span>
                                                <small>{row.advisor.email}</small>
                                            </span>
                                        ) : <span className="advising-sub">Not assigned</span>}
                                    </td>
                                    <td>
                                        {row.advisingReasons.length > 0 ? (
                                            <div className="advising-badges">
                                                {row.advisingReasons.map((reason) => <span className="badge badge-accent" key={reason}>{reason}</span>)}
                                            </div>
                                        ) : <span className="advising-sub">None</span>}
                                    </td>
                                    <td>
                                        <div className="advising-badges">
                                            <span className={workflowBadgeClass(row.workflowStatus)}>{row.workflowStatus}</span>
                                            {row.pendingRequestTypes.map((type) => (
                                                <span className="badge badge-warning" key={type}>{REQUEST_TYPE_LABELS[type] ?? type} request</span>
                                            ))}
                                        </div>
                                    </td>
                                    <td className="advising-blocking">{row.blockingStep}</td>
                                    <td className="advising-date">{formatDateTime(row.lastUpdatedAt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
