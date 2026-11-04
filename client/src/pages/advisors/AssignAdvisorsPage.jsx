import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import SectionTabs from "../../components/patterns/SectionTabs.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState, PageHeader } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import AssignAdvisorDialog from "./AssignAdvisorDialog.jsx";
import EmailResultAlert from "./EmailResultAlert.jsx";
import { ADVISOR_TABS, studentCount } from "./advisorsShared.js";
import "./Advisors.css";

const FILTER_KEYS = ["advisor", "major", "semester"];
const SEMESTERS = Array.from({ length: 10 }, (_, index) => index + 1);

// The API returns every advising student, so search and filters run on them here.
function matches(student, { q, advisor, major, semester }) {
    const text = q?.toLowerCase();
    if (text && ![student.fullName, student.email, student.studentId].some((value) => value?.toLowerCase().includes(text))) return false;
    if (advisor === "none" && student.advisor) return false;
    if (advisor && advisor !== "none" && student.advisor?._id !== advisor) return false;
    if (major === "none" && student.major) return false;
    if (major && major !== "none" && student.major !== major) return false;
    if (semester && student.currentSemester !== Number(semester)) return false;
    return true;
}

export default function AssignAdvisorsPage() {
    const [advisors, setAdvisors] = useState([]);
    const [selected, setSelected] = useState(null);
    const [result, setResult] = useState(null);

    const query = useListQuery({
        filterKeys: FILTER_KEYS,
        load: async (params, signal) => (await axiosClient.get("/students/advising", { signal })).data.students.filter((student) => matches(student, params)),
    });
    const { filters, rows } = query;
    const hasFilters = query.activeCount > 0;
    const count = rows?.length ?? 0;
    const resultLabel = query.initialLoading ? "Loading..." : query.refreshing ? "Updating..." : rows ? `${studentCount(count)}${hasFilters ? " match" : ""}` : "";

    useEffect(() => {
        const controller = new AbortController();
        axiosClient.get("/advisors", { signal: controller.signal })
            .then(({ data }) => setAdvisors(data.advisors))
            .catch(() => {
                // The filter keeps its other choices; the list itself reports any failure.
            });
        return () => controller.abort();
    }, []);

    return (
        <div>
            <PageHeader title="Advisors" />
            <SectionTabs label="Advisors" items={ADVISOR_TABS} />
            {result && <EmailResultAlert result={result} onDismiss={() => setResult(null)} />}

            <ListToolbar query={query} searchLabel="Search by name, student ID or email" resultLabel={resultLabel}>
                <FilterSelect label="Advisor" value={filters.advisor} onChange={(value) => query.setFilter("advisor", value)}>
                    <option value="">All students</option>
                    <option value="none">No advisor</option>
                    {advisors.filter((advisor) => advisor.inAdvisingSystem || advisor.assignedStudentCount > 0).map((advisor) => <option key={advisor._id} value={advisor._id}>{advisor.fullName}</option>)}
                </FilterSelect>
                <FilterSelect label="Major" value={filters.major} onChange={(value) => query.setFilter("major", value)}>
                    <option value="">All majors</option>
                    <option value="CS">CS</option>
                    <option value="DMET">DMET</option>
                    <option value="none">Undeclared</option>
                </FilterSelect>
                <FilterSelect label="Semester" value={filters.semester} onChange={(value) => query.setFilter("semester", value)}>
                    <option value="">All semesters</option>
                    {SEMESTERS.map((semester) => <option key={semester} value={semester}>Semester {semester}</option>)}
                </FilterSelect>
            </ListToolbar>

            {query.error && rows && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>
                    {query.error} The results below may be out of date.
                </Alert>
            )}

            {query.initialLoading ? (
                <LoadingState label="Loading advising students..." />
            ) : !rows ? (
                <ErrorState message={query.error} onRetry={query.retry} />
            ) : rows.length === 0 ? (
                <div className="card">
                    {hasFilters
                        ? <EmptyState icon={Users} title="No students match these filters" description="Clear a filter or change your search." action={<Button onClick={query.clear}>Clear all</Button>} />
                        : <EmptyState icon={Users} title="There are no advising students" />}
                </div>
            ) : (
                <div className={`card advisor-table-wrap ${query.refreshing ? "is-refreshing" : ""}`} aria-busy={query.refreshing}>
                    <table className="table advisor-table">
                        <thead>
                            <tr>
                                <th scope="col">Student</th>
                                <th scope="col">Major · Semester</th>
                                <th scope="col">Advisor</th>
                                <th scope="col"><span className="sr-only">Actions</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((student) => (
                                <tr key={student._id}>
                                    <td>
                                        <Link className="advisor-link" to={`/staff/students/${student._id}`}>{student.fullName}</Link>
                                        <small>{[student.studentId, student.email].filter(Boolean).join(" · ")}</small>
                                        {!student.isActive && <span className="badge badge-danger">Deactivated</span>}
                                    </td>
                                    <td className="advisor-nowrap">{student.major || "Undeclared"} · {student.currentSemester}</td>
                                    <td>
                                        {student.advisor
                                            ? <>{student.advisor.fullName}<small>{student.advisor.email}</small></>
                                            : <span className="badge badge-warning">No advisor</span>}
                                    </td>
                                    <td className="advisor-action">
                                        <Button
                                            className="btn-sm"
                                            variant={student.advisor ? "secondary" : "outline"}
                                            onClick={() => { setResult(null); setSelected(student); }}
                                            aria-label={`${student.advisor ? "Change" : "Assign"} advisor for ${student.fullName}`}
                                        >
                                            {student.advisor ? "Change" : "Assign"}
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {selected && (
                <AssignAdvisorDialog
                    student={selected}
                    onClose={() => setSelected(null)}
                    onAssigned={(_, next) => {
                        setSelected(null);
                        setResult(next);
                        query.retry();
                    }}
                />
            )}
        </div>
    );
}
