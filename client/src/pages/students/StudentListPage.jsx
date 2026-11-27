import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Users } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState, PageHeader } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import { REQUEST_TYPE_LABELS, SCHEDULE_STATUS_LABELS, WORKFLOW_STATUSES, formatDateTime, getStudentArea, workflowBadgeClass } from "./studentsShared.js";
import "./Students.css";

const ADVISOR_FILTERS = ["advisor", "major", "reason", "scheduleStatus", "pendingRequestType"];
const STAFF_FILTERS = ["studentType", "advisor", "major", "currentSemester", "academicStanding", "workflowStatus", "blockingStep", "accountStatus"];
const PRIMARY_ADVISOR_FILTERS = ["scheduleStatus", "reason", "major"];
const PRIMARY_STAFF_FILTERS = ["studentType", "advisor", "workflowStatus"];

const REASON_OPTIONS = [
    ["probation", "Probation"],
    ["transfer", "Transfer"],
    ["undeclared_major", "Undeclared major"],
    ["unattended", "Unattended courses"],
    ["failed_season", "More than two failed courses in a season"],
];

function studentCount(count, hasFilters) {
    return `${count} ${count === 1 ? "student" : "students"}${hasFilters ? " match" : ""}`;
}

export default function StudentListPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const isAdvisor = user.permissionRole === "advisor";
    const { basePath, endpoint } = getStudentArea(user.permissionRole);
    const [options, setOptions] = useState({ advisors: [], blockingSteps: [] });

    const query = useListQuery({
        filterKeys: isAdvisor ? ADVISOR_FILTERS : STAFF_FILTERS,
        load: async (params, signal) => (await axiosClient.get(endpoint, { params, signal })).data.students,
    });
    const { filters, rows } = query;
    const hasFilters = query.activeCount > 0;

    // Filter choices come from the whole list once, so they don't shrink as filters narrow the results.
    useEffect(() => {
        const controller = new AbortController();
        axiosClient.get(endpoint, { signal: controller.signal }).then(({ data }) => {
            const advisors = new Map();
            const blockingSteps = new Set();
            for (const student of data.students) {
                if (student.advisor) advisors.set(student.advisor._id, student.advisor.fullName);
                if (student.blockingStep) blockingSteps.add(student.blockingStep);
            }
            setOptions({
                advisors: [...advisors].sort((a, b) => a[1].localeCompare(b[1])),
                blockingSteps: [...blockingSteps].sort((a, b) => a.localeCompare(b)),
            });
        }).catch(() => {
            // The filter keeps its "All" choice; the list itself reports any failure.
        });
        return () => controller.abort();
    }, [endpoint]);

    function setter(key) {
        return (value) => query.setFilter(key, value);
    }

    function openFromRow(event, id) {
        if (event.target.closest("a, button")) return;
        navigate(`${basePath}/${id}${query.search}`);
    }

    const advisorName = (id) => options.advisors.find(([value]) => value === id)?.[1] ?? "Selected advisor";
    // How each applied filter reads in its chip.
    const CHIP_LABELS = {
        studentType: (value) => (value === "advising" ? "Advising students" : "Normal students"),
        advisor: (value) => (value === "me" ? "My assigned students" : value === "none" ? "No advisor" : advisorName(value)),
        major: (value) => (value === "none" ? "Undeclared major" : value),
        currentSemester: (value) => `Semester ${value}`,
        academicStanding: (value) => value,
        workflowStatus: (value) => `Workflow: ${value}`,
        blockingStep: (value) => `Blocking: ${value}`,
        accountStatus: (value) => (value === "active" ? "Active accounts" : "Inactive accounts"),
        reason: (value) => REASON_OPTIONS.find(([option]) => option === value)?.[1] ?? value,
        scheduleStatus: (value) => `Schedule: ${SCHEDULE_STATUS_LABELS[value] ?? value}`,
        pendingRequestType: (value) => `${REQUEST_TYPE_LABELS[value] ?? value} request`,
    };

    const controls = {
        studentType: (
            <FilterSelect key="studentType" label="Student type" value={filters.studentType} onChange={setter("studentType")}>
                <option value="">All types</option>
                <option value="normal">Normal</option>
                <option value="advising">Advising</option>
            </FilterSelect>
        ),
        advisor: (
            <FilterSelect key="advisor" label="Advisor" value={filters.advisor} onChange={setter("advisor")}>
                <option value="">All advisors</option>
                {isAdvisor && <option value="me">My assigned students</option>}
                <option value="none">No advisor</option>
                {options.advisors.filter(([id]) => !isAdvisor || id !== user._id).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                {filters.advisor && !["me", "none"].includes(filters.advisor) && !options.advisors.some(([id]) => id === filters.advisor) && <option value={filters.advisor}>Selected advisor</option>}
            </FilterSelect>
        ),
        major: (
            <FilterSelect key="major" label="Major" value={filters.major} onChange={setter("major")}>
                <option value="">All majors</option>
                <option value="CS">CS</option>
                <option value="DMET">DMET</option>
                <option value="none">Undeclared</option>
            </FilterSelect>
        ),
        reason: (
            <FilterSelect key="reason" label="Advising reason" value={filters.reason} onChange={setter("reason")}>
                <option value="">All reasons</option>
                {REASON_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </FilterSelect>
        ),
        scheduleStatus: (
            <FilterSelect key="scheduleStatus" label="Schedule status" value={filters.scheduleStatus} onChange={setter("scheduleStatus")}>
                <option value="">Any status</option>
                {Object.entries(SCHEDULE_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </FilterSelect>
        ),
        pendingRequestType: (
            <FilterSelect key="pendingRequestType" label="Pending request" value={filters.pendingRequestType} onChange={setter("pendingRequestType")}>
                <option value="">Any request</option>
                {Object.entries(REQUEST_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </FilterSelect>
        ),
        currentSemester: (
            <FilterSelect key="currentSemester" label="Semester" value={filters.currentSemester} onChange={setter("currentSemester")}>
                <option value="">All semesters</option>
                {Array.from({ length: 10 }, (_, index) => index + 1).map((semester) => <option key={semester} value={semester}>Semester {semester}</option>)}
            </FilterSelect>
        ),
        academicStanding: (
            <FilterSelect key="academicStanding" label="Standing" value={filters.academicStanding} onChange={setter("academicStanding")}>
                <option value="">All standings</option>
                <option value="Good Academic Standing">Good Academic Standing</option>
                <option value="Probation">Probation</option>
            </FilterSelect>
        ),
        workflowStatus: (
            <FilterSelect key="workflowStatus" label="Workflow" value={filters.workflowStatus} onChange={setter("workflowStatus")}>
                <option value="">All statuses</option>
                {WORKFLOW_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
            </FilterSelect>
        ),
        blockingStep: (
            <FilterSelect key="blockingStep" label="Blocking step" value={filters.blockingStep} onChange={setter("blockingStep")}>
                <option value="">All steps</option>
                {options.blockingSteps.map((step) => <option key={step} value={step}>{step}</option>)}
            </FilterSelect>
        ),
        accountStatus: (
            <FilterSelect key="accountStatus" label="Account" value={filters.accountStatus} onChange={setter("accountStatus")}>
                <option value="">All accounts</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
            </FilterSelect>
        ),
    };
    // The few filters people use most stay in view; the rest sit behind "All filters".
    const primary = isAdvisor ? PRIMARY_ADVISOR_FILTERS : PRIMARY_STAFF_FILTERS;
    const more = (isAdvisor ? ADVISOR_FILTERS : STAFF_FILTERS).filter((key) => !primary.includes(key));
    const chips = (isAdvisor ? ADVISOR_FILTERS : STAFF_FILTERS)
        .filter((key) => filters[key])
        .map((key) => ({ key, label: CHIP_LABELS[key](filters[key]), onRemove: () => query.setFilter(key, "") }));

    const myStudentsOnly = filters.advisor === "me";
    const resultLabel = query.initialLoading ? "Loading..." : query.refreshing ? "Updating..." : rows ? studentCount(rows.length, hasFilters) : "";

    return (
        <div>
            <PageHeader title="Students" />

            <ListToolbar
                query={query}
                searchLabel="Search by name, student ID or email"
                resultLabel={resultLabel}
                moreFilters={more.map((key) => controls[key])}
                moreActiveCount={more.filter((key) => filters[key]).length}
                chips={chips}
                actions={isAdvisor && (
                    <Button aria-pressed={myStudentsOnly} variant={myStudentsOnly ? "outline" : "secondary"} icon={Users} onClick={() => query.setFilter("advisor", myStudentsOnly ? "" : "me")}>
                        My assigned students
                    </Button>
                )}
            >
                {primary.map((key) => controls[key])}
            </ListToolbar>

            {query.error && rows && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>
                    {query.error} The results below may be out of date.
                </Alert>
            )}

            {query.initialLoading ? (
                <LoadingState label="Loading students..." />
            ) : !rows ? (
                <ErrorState message={query.error} onRetry={query.retry} />
            ) : rows.length === 0 ? (
                <div className="card">
                    {hasFilters
                        ? <EmptyState icon={Users} title="No students match these filters" description="Clear a filter or change your search." action={<Button onClick={query.clear}>Clear all</Button>} />
                        : <EmptyState icon={Users} title="There are no students yet" />}
                </div>
            ) : (
                <div className={`card student-table-wrap ${query.refreshing ? "is-refreshing" : ""}`} aria-busy={query.refreshing}>
                    <table className="table student-table">
                        <thead>
                            <tr>
                                <th scope="col">Student</th>
                                {!isAdvisor && <th scope="col">Type</th>}
                                <th scope="col">Major · Semester</th>
                                <th scope="col">Advisor</th>
                                <th scope="col">{isAdvisor ? "Advising reasons" : "Standing"}</th>
                                <th scope="col">Workflow</th>
                                <th scope="col">Blocking step</th>
                                <th scope="col">Last updated</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((student) => (
                                <tr className="student-row" key={student._id} onClick={(event) => openFromRow(event, student._id)}>
                                    <td>
                                        <Link className="student-link" to={`${basePath}/${student._id}${query.search}`}>{student.fullName}</Link>
                                        <small>{[student.studentId, student.email].filter(Boolean).join(" · ")}</small>
                                        {!student.isActive && <span className="badge badge-danger">Inactive</span>}
                                    </td>
                                    {!isAdvisor && <td>{student.studentType === "advising" ? "Advising" : "Normal"}</td>}
                                    <td>{student.major || "Undeclared"} · {student.currentSemester}</td>
                                    <td>
                                        {student.advisor
                                            ? (isAdvisor && student.advisor._id === user._id ? `${student.advisor.fullName} (you)` : student.advisor.fullName)
                                            : <span className="muted">None</span>}
                                    </td>
                                    <td>
                                        {isAdvisor
                                            ? (student.advisingReasons.length > 0
                                                ? <span className="student-badges">{student.advisingReasons.map((reason) => <span className="badge badge-accent" key={reason}>{reason}</span>)}</span>
                                                : <span className="muted">None</span>)
                                            : <span className={student.academicStanding === "Probation" ? "badge badge-warning" : ""}>{student.academicStanding}</span>}
                                    </td>
                                    <td>
                                        <span className="student-badges">
                                            <span className={workflowBadgeClass(student.workflowStatus)}>{student.workflowStatus}</span>
                                            {isAdvisor && student.pendingRequestTypes.map((type) => <span className="badge badge-warning" key={type}>{REQUEST_TYPE_LABELS[type] ?? type} request</span>)}
                                        </span>
                                    </td>
                                    <td className="student-blocking">{student.blockingStep}</td>
                                    <td className="student-updated">{formatDateTime(student.lastUpdatedAt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
